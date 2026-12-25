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
