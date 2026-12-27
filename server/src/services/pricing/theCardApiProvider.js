import {
  buildSearchQuery,
  buildExactQueryCandidates,
  buildCrossSetQuery,
  buildSetSearchQuery,
  buildBroadSearchQuery,
} from "./buildQuery.js";
import { ebaySoldSearchUrl } from "./ebaySoldLink.js";
import { filterCompsByVisualMatch } from "./visualMatch.js";

const BASE_URL = "https://www.thecardapi.com/api/v1/market/sales";
const GRADING_MENTION = /\b(PSA|BGS|SGC|CSG|HGA|CGC)\s*\d/i;
const PARALLEL_MENTION = /\b(refractor|prizm|x-?fractor|wave|mojo|shimmer|die-?cut|negative)\b/i;
const PATCH_MENTION = /\b(patch|relic|jersey|swatch|memorabilia)\b/i;
const AUTO_MENTION = /\b(auto(graph)?|signed|signature)\b/i;
// Matches "45/99", bare "/99", and "#/50" alike -- titles are inconsistent
// about including the numerator, but always include "/<print run>".
const NUMBERED_MENTION = /\/\s*\d{1,4}\b/;

export function isTheCardApiConfigured() {
  return Boolean(process.env.THECARDAPI_KEY);
}

// Grading status massively affects price (a raw card and a PSA 10 of the
// same card can differ by 10-100x). When THIS card is graded, a mismatch
// isn't a minor wording difference to shrug off -- pricing a PSA 10 off raw
// sales (or an ungraded guess off a different grade's sales) is pricing a
// different product entirely, so that direction never falls back to the
// unfiltered list. But the reverse -- this card is ungraded/raw, and the
// real sold listings found all happen to mention a grade -- is common (a
// large share of tracked completed sales for many cards are graded
// submissions) and was turning "no exact grade to exclude" into "no data at
// all" for plenty of perfectly ordinary ungraded cards. That direction DOES
// fall back, since some real same-card sales (even if several are graded)
// beat reporting nothing.
function filterByGradeMatch(comps, card) {
  if (card.isGraded && card.gradingCompany && card.grade) {
    const needle = `${card.gradingCompany} ${card.grade}`.toLowerCase();
    return comps.filter((c) => c.title.toLowerCase().includes(needle));
  }
  const filtered = comps.filter((c) => !GRADING_MENTION.test(c.title));
  return filtered.length > 0 ? filtered : comps;
}

// Parallels (Refractors, Prizm colors, etc.) can be worth many times the
// base card. Same asymmetry as filterByGradeMatch: this only applies when
// the card has NO parallel noted (a plain base card), so there's no
// "mispricing a specific parallel" direction to protect here -- falling
// back to the unfiltered list when every found comp happens to look like a
// parallel is reasonable rather than reporting no data for an ordinary base
// card.
function filterByParallelMatch(comps, card) {
  if (card.parallel) return comps;
  const filtered = comps.filter((c) => !PARALLEL_MENTION.test(c.title));
  return filtered.length > 0 ? filtered : comps;
}

// A relic/patch card and a plain base card of the same player/year are
// different products with very different values. Same asymmetry as
// filterByGradeMatch: when this card IS a relic, no fallback (pricing a
// patch card off base-card sales is pricing a different product). When
// it's NOT a relic (the common case) and every found comp happens to
// mention a patch/relic, fall back rather than report no data for an
// ordinary non-relic card.
function filterByPatchMatch(comps, card) {
  if (card.isRelic) return comps.filter((c) => PATCH_MENTION.test(c.title));
  const filtered = comps.filter((c) => !PATCH_MENTION.test(c.title));
  return filtered.length > 0 ? filtered : comps;
}

// Same idea for autographs -- a signed card is typically worth far more.
// This one matters most: an autographed, numbered rookie card has
// essentially nothing in common, price-wise, with a plain base card or an
// unnumbered insert of the same player -- falling back to "use whatever was
// found anyway" here is how a /25 autograph ends up priced off a $3 base
// card. No fallback to the unfiltered list.
function filterByAutoMatch(comps, card) {
  return card.isAutograph
    ? comps.filter((c) => AUTO_MENTION.test(c.title))
    : comps.filter((c) => !AUTO_MENTION.test(c.title));
}

// If the card is a numbered parallel (e.g. "/25"), a broadened search should
// only use other numbered-parallel sales, never unnumbered base-card sales --
// base commons of the same insert can sell for a tiny fraction of any
// numbered parallel. We can't always match the exact print run, but matching
// "is numbered at all" is a meaningful signal on its own. No fallback to the
// unfiltered list, for the same reason as filterByAutoMatch above.
function filterByNumberedMatch(comps, card) {
  const cardIsNumbered = /\d/.test(card.parallel ?? "");
  if (!cardIsNumbered) return comps;
  return comps.filter((c) => NUMBERED_MENTION.test(c.title));
}

function applyFilters(comps, card) {
  let result = filterByGradeMatch(comps, card);
  result = filterByParallelMatch(result, card);
  result = filterByPatchMatch(result, card);
  result = filterByAutoMatch(result, card);
  result = filterByNumberedMatch(result, card);
  return result;
}

function extractPrintRun(text) {
  const match = /\/\s*(\d{1,4})\b/.exec(text ?? "");
  return match ? parseInt(match[1], 10) : null;
}

// Price does NOT scale 1:1 with print run rarity -- a /25 is not simply
// "4x rarer than /99, so 4x the price." Same-player sold-price pairs across
// this insert are extremely noisy (ranging from an outright decrease to a
// 6x jump for the same /99-or-/50 -> /25 move), so hype/buzz swamps rarity
// as a price driver far more than a clean statistical curve would suggest.
// 0.55 is calibrated against real-world collector feedback (a card show
// floor and an explicit expected ceiling: an $80 /99 card topping out
// around $170 at /25, not ~$290 that a near-linear exponent implied).
const RARITY_EXPONENT = 0.55;

// When comps are the same insert/set but a different (and identifiable)
// print run than the card itself, scale each comp's real sold price by the
// rarity curve above to approximate what the card's own print run would
// fetch, rather than reporting a different parallel's price as-is. The
// original sold price is preserved on each comp (never hidden) alongside
// the scaled estimate used for averaging.
function scaleByPrintRun(comps, card) {
  const cardPrintRun = extractPrintRun(card.parallel);
  if (!cardPrintRun) return comps.map((c) => ({ ...c, estimatedPrice: c.price }));
  return comps.map((c) => {
    const compPrintRun = extractPrintRun(c.title);
    if (!compPrintRun || compPrintRun === cardPrintRun) {
      return { ...c, estimatedPrice: c.price };
    }
    const estimatedPrice = Number(
      (c.price * (compPrintRun / cardPrintRun) ** RARITY_EXPONENT).toFixed(2)
    );
    return { ...c, printRun: compPrintRun, estimatedPrice };
  });
}

async function fetchSales(query, apiKey) {
  const params = new URLSearchParams({ q: query, limit: "20" });
  const res = await fetch(`${BASE_URL}?${params.toString()}`, {
    headers: { "x-market-api-key": apiKey },
  });
  if (!res.ok) {
    throw new Error(`The Card API request failed: ${res.status} ${await res.text()}`);
  }
  const { data: sales = [] } = await res.json();
  return sales
    .map((sale) => ({
      title: sale.title,
      // An "accepted offer" sale (negotiated, not the listed price) often
      // comes back with price/price_usd both null, even though it's a real
      // completed transaction -- about 1 in 8 real comps in a spot-check.
      // original_price (the pre-offer asking price) is the only number
      // available for those, so it's used as an approximation rather than
      // silently discarding a genuine sale.
      price: sale.price_usd ?? sale.price ?? sale.original_price,
      date: sale.sale_date,
      url: sale.listing_url,
      imageUrl: sale.image_url ?? sale.thumbnail_url ?? null,
    }))
    .filter((sale) => typeof sale.price === "number");
}

const DISCLAIMERS = {
  exact: "Based on real recent sold prices (mostly from eBay), via The Card API.",
  set: "No sales matched this exact parallel/print-run, so this estimate is based on other copies of the same insert/set (same player, year, brand, and insert name) and may run higher or lower than this specific parallel's real value.",
  setScaled:
    "No sales matched this exact print run, so comps from other print runs of the same insert/player were scaled by rarity (price scales roughly inversely with print run for this product) to approximate this card's specific parallel.",
  broad: "No sales matched this card's specific insert or set, so this estimate is based on a broader search (same player/year/brand, any set or parallel) and may not reflect this specific card's value.",
  crossSet:
    "No sales matched this card's specific set/insert name, but real sales of the same player at this exact print run were found under a different release name -- this may be the same parallel sold under a different listing title, or it may be a different product that happens to share a print run. Double-check a sample listing before relying on this price.",
};

// Appended to a tier's base disclaimer whenever a photo check actually ran
// (as opposed to being skipped for lack of a photo/API key). sameParallel is
// used by tiers that require an exact color/pattern match (set, crossSet);
// sameProduct by the one tier (broad) that's deliberately looser and only
// requires the same underlying product.
const VERIFIED_SUFFIX = {
  sameParallel:
    " This card's own photo was compared against each comp's photo and confirmed to show the same design and parallel.",
  sameProduct:
    " This card's own photo was compared against each comp's photo and confirmed to show the same underlying card product, even though some may be a different parallel color or print run.",
};

// Only trusted for the loosest-matched tiers (set, crossSet, broad) -- see
// visualMatch.js for why the plain "exact" tier doesn't need this. Returns
// the comps unchanged when a visual check can't run at all (no photo, no
// API key, a failed request), so "couldn't check" falls back to trusting
// the text match rather than being treated the same as "checked and rejected".
async function visuallyConfirm(comps, card, { requireSameParallel = true } = {}) {
  const verified = await filterCompsByVisualMatch(card.photoFilename, comps, { requireSameParallel });
  return verified === null ? { comps, verified: false } : { comps: verified, verified: true };
}

function summarize(comps, query, tier, { verified = false, requireSameParallel = true } = {}) {
  const wasScaled = tier === "set" && comps.some((c) => c.printRun);
  const prices = comps.map((c) => c.estimatedPrice ?? c.price).sort((a, b) => a - b);
  const average = prices.reduce((a, b) => a + b, 0) / prices.length;
  const base = wasScaled ? DISCLAIMERS.setScaled : DISCLAIMERS[tier];
  const suffix = verified ? VERIFIED_SUFFIX[requireSameParallel ? "sameParallel" : "sameProduct"] : "";
  return {
    source: "thecardapi-sold",
    query,
    average: Number(average.toFixed(2)),
    low: Number(prices[0].toFixed(2)),
    high: Number(prices[prices.length - 1].toFixed(2)),
    comps,
    verifyUrl: ebaySoldSearchUrl(query),
    disclaimer: base + suffix,
    fetchedAt: new Date().toISOString(),
  };
}

// Uses thecardapi.com's free tier (no credit card required) to pull real
// completed sale prices (not just active listings) for a card, mostly
// sourced from eBay sold transactions. Tries progressively broader searches
// (exact card -> same insert/set, any parallel -> same player, any set) so a
// brand-new or very low-print-run card still gets the most relevant estimate
// available rather than silently falling back to unrelated comps.
export async function getTheCardApiPriceEstimate(card) {
  const apiKey = process.env.THECARDAPI_KEY;
  if (!apiKey) {
    throw Object.assign(new Error("THECARDAPI_KEY is not set on the server."), { statusCode: 503 });
  }

  // A single rigid "exact" query is fragile: AI photo-identification can get
  // a card number or a parallel's color name locally wrong (a "Yellow"
  // parallel photographed under warm light can easily read as "Gold"), and
  // a fully-spelled-out set name ("... UEFA Champions League") often doesn't
  // match how sellers actually abbreviate it in listing titles. Each
  // candidate below relaxes one more of those unreliable fields while always
  // keeping the player name and print run, so a wrong color guess doesn't
  // cause a real sale of the exact same card to be missed entirely.
  const cardPrintRun = extractPrintRun(card.parallel);
  const exactCandidates = buildExactQueryCandidates(card);
  for (const candidateQuery of exactCandidates) {
    const comps = applyFilters(await fetchSales(candidateQuery, apiKey), card);
    // "Exact" must mean exact: if this card has a known print run, a comp has
    // to match that same print run to count. Without this, a /99 sale could
    // get averaged in at face value (no rarity scaling -- that only happens in
    // the broader "set" tier below) under the "exact" label, silently passing
    // off a different parallel's price as this card's own.
    const matched = cardPrintRun ? comps.filter((c) => extractPrintRun(c.title) === cardPrintRun) : comps;
    if (matched.length > 0) {
      return summarize(matched, candidateQuery, "exact");
    }
  }

  // One more attempt before giving up on an exact match: drop the set name
  // entirely but keep the print run. This is only safe as its own cautious
  // tier (not folded into "exact" above) -- see buildCrossSetQuery's comment
  // for why a print-run-only match outside the known set can't be trusted
  // as confidently as one that also matched the set name.
  if (cardPrintRun) {
    const crossSetQuery = buildCrossSetQuery(card);
    if (crossSetQuery && !exactCandidates.includes(crossSetQuery)) {
      const crossSetComps = applyFilters(await fetchSales(crossSetQuery, apiKey), card);
      const matched = crossSetComps.filter((c) => extractPrintRun(c.title) === cardPrintRun);
      if (matched.length > 0) {
        const { comps: confirmed, verified } = await visuallyConfirm(matched, card, { requireSameParallel: true });
        if (confirmed.length > 0) {
          return summarize(confirmed, crossSetQuery, "crossSet", { verified, requireSameParallel: true });
        }
      }
    }
  }

  const exactQuery = buildSearchQuery(card);
  const setQuery = buildSetSearchQuery(card);
  if (setQuery !== exactQuery) {
    const setComps = applyFilters(await fetchSales(setQuery, apiKey), card);
    if (setComps.length > 0) {
      // This query drops the parallel/color entirely to find other print
      // runs of the same insert to scale -- but a set with several
      // different-colored parallels (common for Prizm/refractor-style
      // products) can turn up a genuinely different color than this card's
      // own, which print-run scaling has no way to detect (it only reads
      // the print-run number, not the color word). A photo check catches
      // that the way the "set" tier's own text query can't.
      const { comps: confirmed, verified } = await visuallyConfirm(setComps, card, { requireSameParallel: true });
      if (confirmed.length > 0) {
        return summarize(scaleByPrintRun(confirmed, card), setQuery, "set", { verified, requireSameParallel: true });
      }
    }
  }

  const broadQuery = buildBroadSearchQuery(card);
  if (broadQuery !== exactQuery && broadQuery !== setQuery) {
    const broadComps = applyFilters(await fetchSales(broadQuery, apiKey), card);
    if (broadComps.length > 0) {
      const { comps: confirmed, verified } = await visuallyConfirm(broadComps, card, { requireSameParallel: false });
      if (confirmed.length > 0) {
        return summarize(confirmed, broadQuery, "broad", { verified, requireSameParallel: false });
      }
    }
  }

  return {
    source: "thecardapi-sold",
    query: exactQuery,
    average: null,
    low: null,
    high: null,
    comps: [],
    verifyUrl: ebaySoldSearchUrl(exactQuery),
    disclaimer: "No recent sold listings matched this search, even broadened. Try adjusting the card details.",
    fetchedAt: new Date().toISOString(),
  };
}
