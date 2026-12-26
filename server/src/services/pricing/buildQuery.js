// Multi-year season formats ("2025/2026", "2025-26", "2025/26") break full-text
// search on the pricing API entirely (a query containing the literal string
// "2025/2026" returns zero results, even though "2025" alone matches hundreds
// of the exact same listings). Searches should use just the first year.
function normalizeYearForSearch(year) {
  const match = /\d{4}/.exec(String(year ?? ""));
  return match ? match[0] : year ?? "";
}

// The AI identifier is supposed to keep `parallel` a short tag ("Orange /25"),
// but sometimes writes a full descriptive sentence instead (e.g. "Roundball
// Remnants insert, Orange /25 (serial appears to be 20/25)"). Feeding that
// whole sentence into full-text search can return zero matches -- extra
// noise words like "insert" or "serial" narrow an AND-style search to
// nothing -- even when real sold comps for this exact parallel exist. Pull
// out just the print run and the word (usually a color) right before it.
function cleanParallelForSearch(parallel) {
  if (!parallel) return "";
  const match = /([A-Za-z]+)?\s*\/\s*(\d{1,4})/.exec(parallel);
  if (!match) return parallel.split(/\s+/).slice(0, 3).join(" ");
  const [, word, printRun] = match;
  return word ? `${word} /${printRun}` : `/${printRun}`;
}

// Note: "patch"/"relic" is deliberately NOT injected as a search term here,
// even when card.isRelic is true. Real listings are titled inconsistently
// ("Patch", "Jersey", "Relic", "Swatch", "MEM"...), so adding a literal word
// to the full-text query narrows recall sharply. Relic/patch matching is
// handled by post-fetch filtering (see filterByPatchMatch in the provider),
// which checks all of those synonyms against results already found.
export function buildSearchQuery(card) {
  const parts = [
    normalizeYearForSearch(card.year),
    card.brand,
    card.setName,
    card.playerName,
    card.cardNumber,
    cleanParallelForSearch(card.parallel),
    card.isRookie ? "RC" : "",
    card.isAutograph ? "auto" : "",
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

// Just the print run ("/275"), no color/variant word. A parallel's color
// name is judged from a photo and is genuinely unreliable (warm lighting can
// make "Yellow" read as "Gold", for example), but the print run is printed
// on the card as a plain number and is far more trustworthy -- so it's worth
// keeping even when we give up on the color word matching real listings.
function printRunOnly(parallel) {
  const match = /\/\s*(\d{1,4})/.exec(parallel ?? "");
  return match ? `/${match[1]}` : "";
}

// A set name like "Stadium Club Chrome UEFA Champions League" is accurate
// but sellers usually abbreviate the competition/league part ("UEFA", "UCL",
// or nothing at all), so requiring every word to appear can zero out a
// search that would otherwise find real matches. Trimming to roughly the
// first half of the words keeps the stable "flagship" part of the name
// (e.g. "Stadium Club Chrome") while dropping the part most likely to be
// phrased differently by a real listing.
function setNameHalfPrefix(setName) {
  const words = (setName ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return setName ?? "";
  return words.slice(0, Math.ceil(words.length / 2)).join(" ");
}

// A priority-ordered list of candidate queries for the "exact" tier, each
// relaxing one more field that AI photo-identification sometimes gets
// locally wrong (card number, parallel color, a verbose/unabbreviated set
// name) -- while always keeping the player name and the print run, since
// those are both reliable and the main drivers of a numbered card's value.
// The caller should use the first candidate that returns real matches,
// rather than always falling back to the full (least forgiving) query.
export function buildExactQueryCandidates(card) {
  const year = normalizeYearForSearch(card.year);
  const flags = [
    card.isRookie ? "RC" : "",
    card.isAutograph ? "auto" : "",
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  const fullParallel = cleanParallelForSearch(card.parallel);
  const bareParallel = printRunOnly(card.parallel);
  const join = (parts) => parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

  const candidates = [
    join([year, card.brand, card.setName, card.playerName, card.cardNumber, fullParallel, ...flags]),
    join([year, card.brand, card.setName, card.playerName, fullParallel, ...flags]),
    join([year, card.brand, card.setName, card.playerName, bareParallel, ...flags]),
    join([year, card.brand, setNameHalfPrefix(card.setName), card.playerName, bareParallel, ...flags]),
    join([year, card.brand, card.playerName, bareParallel, ...flags]),
  ];

  return [...new Set(candidates.filter(Boolean))];
}

// Mid-tier fallback: drops the exact parallel/card number (which often
// includes a specific color name or print run the user didn't enter verbatim)
// but keeps the insert/set name, so results stay within the same product
// instead of pulling in unrelated cards of the same player.
export function buildSetSearchQuery(card) {
  const parts = [
    normalizeYearForSearch(card.year),
    card.brand,
    card.setName,
    card.playerName,
    card.isRookie ? "RC" : "",
    card.isAutograph ? "auto" : "",
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

// Broader fallback used when the exact search (including set/insert name and
// parallel) turns up no comps -- common for brand-new or very low-print-run
// cards that may not have any recorded sales yet for that specific insert.
export function buildBroadSearchQuery(card) {
  const parts = [
    normalizeYearForSearch(card.year),
    card.brand,
    card.playerName,
    card.isRookie ? "RC" : "",
    card.isAutograph ? "auto" : "",
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
