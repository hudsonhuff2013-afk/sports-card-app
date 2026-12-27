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

// Real listing titles are written in plain ASCII far more often than not --
// an identified player name with an accent ("Suárez") can fail to match
// listings that spell it "Suarez", and a compound proper noun an AI writes
// as one capitalized word ("LaLiga") rarely matches real listings, which
// almost always write it as separate words ("La Liga"). Both are applied to
// every assembled query so neither silently zeroes out a real match.
function normalizeQuery(str) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

// Note: "patch"/"relic", "RC" (rookie), and "auto" are deliberately NOT
// injected as search terms here, even when the corresponding card flag is
// true. Real listings are titled inconsistently (a rookie card may say
// "Rookie Card", "RC", or nothing at all; an autograph may say "auto",
// "Autograph", "Signed", or "AU"), so requiring any one literal word in the
// full-text query can zero out real matches that use different wording.
// All of these are instead handled by post-fetch filtering (see
// filterByPatchMatch/filterByAutoMatch in the provider), which checks every
// known synonym against results already found rather than gambling on one.
export function buildSearchQuery(card) {
  const parts = [
    normalizeYearForSearch(card.year),
    card.brand,
    card.setName,
    card.playerName,
    card.cardNumber,
    cleanParallelForSearch(card.parallel),
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return normalizeQuery(parts.join(" "));
}

// Just the print run ("/275"), no color/variant word. A parallel's color
// name is judged from a photo and is genuinely unreliable (warm lighting can
// make "Yellow" read as "Gold", for example), but the print run is printed
// on the card as a plain number and is far more trustworthy -- so it's worth
// keeping even when we give up on the color word matching real listings. If
// there's no print run at all (a text-only insert name like "Flashback
// Anthology" rather than a numbered parallel), there's no unreliable color
// word to drop in the first place, so the full cleaned text is kept instead
// of being emptied out.
function printRunOnly(parallel) {
  const match = /\/\s*(\d{1,4})/.exec(parallel ?? "");
  return match ? `/${match[1]}` : cleanParallelForSearch(parallel);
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

// Beyond just trimming to "roughly half" the words, a recurring class of
// words gets dropped by real sellers almost universally regardless of
// position in the set name: the specific competition/league a licensed
// product is branded for ("La Liga", "UEFA Champions League", "Premier
// League"...), and a descriptive subtitle after a dash (e.g. "Colecciones
// Este La Liga - Ultimos Fichajes" sellers list as just "Colecciones Este").
// setNameHalfPrefix's word-count heuristic doesn't reliably catch this --
// "La Liga" can fall in the kept first half just as easily as the dropped
// second half, depending on how many words come before it. This strips
// those known phrases explicitly instead of guessing by position.
const COMPETITION_OR_SUBTITLE_WORDS =
  /\b(la\s*liga|uefa|champions\s*league|premier\s*league|serie\s*a|bundesliga|ligue\s*1|copa\s*del\s*rey|club\s*competitions?|ultimos\s*fichajes|liga\s*santander)\b/gi;

function stripCompetitionWords(setName) {
  return (setName ?? "")
    .replace(COMPETITION_OR_SUBTITLE_WORDS, "")
    .replace(/[-–—:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// A multi-player card ("Messi / Luis Suárez / Lamine Yamal / Lewandowski")
// requiring every listed name to appear is rarely satisfiable -- real
// listings often name only some of the players, abbreviate a surname-only
// player to just their surname ("Suarez" rather than "Luis Suarez"), or
// order them differently. The first-listed player alone is usually enough
// to find real comps for the whole card.
function primaryPlayerName(playerName) {
  return (playerName ?? "").split("/")[0].trim();
}

// A priority-ordered list of candidate queries for the "exact" tier, each
// relaxing one more field that AI photo-identification sometimes gets
// locally wrong (card number, parallel color, a verbose/unabbreviated set
// name) -- while always keeping the player name, the print run, and at
// least some form of the set name. The set name is never dropped entirely
// here: different products can share a player and even a coincidental print
// run (e.g. a numbered parallel from an unrelated "Topps Now" release vs.
// the card's actual "Topps Merlin" set), so a query with no set name at all
// risks confidently reporting a wrong product's price as this card's own --
// better to fall through to the explicitly-labeled broader tier than to
// mislabel that as "exact". The caller should use the first candidate that
// returns real matches, rather than always falling back to the full (least
// forgiving) query.
export function buildExactQueryCandidates(card) {
  const year = normalizeYearForSearch(card.year);
  const flags = [card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : ""].filter(
    Boolean
  );
  const fullParallel = cleanParallelForSearch(card.parallel);
  const bareParallel = printRunOnly(card.parallel);
  const join = (parts) => normalizeQuery(parts.filter(Boolean).join(" "));

  const primaryPlayer = primaryPlayerName(card.playerName);
  // stripCompetitionWords needs to run on diacritic-normalized text (its
  // patterns are plain ASCII, e.g. "ultimos" won't match "Últimos"), so this
  // normalizes the set name before stripping rather than after.
  const competitionStrippedSetName = stripCompetitionWords(normalizeQuery(card.setName ?? ""));

  const candidates = [
    join([year, card.brand, card.setName, card.playerName, card.cardNumber, fullParallel, ...flags]),
    join([year, card.brand, card.setName, card.playerName, fullParallel, ...flags]),
    join([year, card.brand, card.setName, card.playerName, bareParallel, ...flags]),
    join([year, card.brand, card.setName, primaryPlayer, bareParallel, ...flags]),
    join([year, card.brand, setNameHalfPrefix(card.setName), primaryPlayer, bareParallel, ...flags]),
    join([year, card.brand, competitionStrippedSetName, primaryPlayer, bareParallel, ...flags]),
  ];

  return [...new Set(candidates.filter(Boolean))];
}

// A single looser query that drops the set name entirely but still keeps the
// exact print run. Sometimes this is genuinely the same parallel sold under
// a related/differently-labeled release (e.g. a Topps Chrome UEFA parallel
// showing up under several sub-brand names); other times it's a pure
// coincidence (a different, unrelated product that happens to share a
// player and print run). Because it can't be told apart reliably, this is
// deliberately NOT part of buildExactQueryCandidates/the "exact" tier -- the
// caller should label results from this query with a distinct, more
// cautious disclaimer rather than calling them exact.
export function buildCrossSetQuery(card) {
  const year = normalizeYearForSearch(card.year);
  const flags = [card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : ""].filter(
    Boolean
  );
  const bareParallel = printRunOnly(card.parallel);
  const primaryPlayer = primaryPlayerName(card.playerName);
  if (!bareParallel) return "";
  return normalizeQuery([year, card.brand, primaryPlayer, bareParallel, ...flags].filter(Boolean).join(" "));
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
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return normalizeQuery(parts.join(" "));
}

// Broader fallback used when the exact search (including set/insert name and
// parallel) turns up no comps -- common for brand-new or very low-print-run
// cards that may not have any recorded sales yet for that specific insert.
export function buildBroadSearchQuery(card) {
  const parts = [
    normalizeYearForSearch(card.year),
    card.brand,
    card.playerName,
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
  ].filter(Boolean);
  return normalizeQuery(parts.join(" "));
}
