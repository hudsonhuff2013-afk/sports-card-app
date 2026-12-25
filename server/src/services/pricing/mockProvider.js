import { buildSearchQuery } from "./buildQuery.js";
import { ebaySoldSearchUrl } from "./ebaySoldLink.js";

// Deterministic hash so the same card always yields the same mock price
// (instead of jumping around randomly every time the page refreshes).
function seedFromString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function estimateBasePrice(card, rand) {
  let base = 8 + rand() * 12; // common base card baseline

  if (card.isRookie) base *= 2.2;
  if (card.isAutograph) base *= 6;
  if (card.parallel) {
    const numberedMatch = /\/(\d+)/.exec(card.parallel);
    if (numberedMatch) {
      const printRun = parseInt(numberedMatch[1], 10);
      if (printRun <= 10) base *= 8;
      else if (printRun <= 50) base *= 4;
      else if (printRun <= 150) base *= 2.2;
      else base *= 1.5;
    } else {
      base *= 1.6; // unnumbered parallel (e.g. silver prizm)
    }
  }
  if (card.isGraded) {
    const grade = parseFloat(card.grade);
    if (!Number.isNaN(grade)) {
      if (grade >= 10) base *= 3.2;
      else if (grade >= 9.5) base *= 2.2;
      else if (grade >= 9) base *= 1.6;
      else if (grade < 7) base *= 0.5;
    }
  }

  const year = parseInt(card.year, 10);
  if (!Number.isNaN(year)) {
    const age = new Date().getFullYear() - year;
    if (age < 0) base *= 1; // future/odd year, ignore
    else if (age <= 1) base *= 1.3; // fresh rookies/hype
    else if (age >= 25) base *= 1.4; // vintage premium
  }

  return base;
}

function titleFor(card, offsetLabel) {
  const bits = [
    card.year,
    card.brand,
    card.setName,
    card.playerName,
    card.cardNumber,
    card.parallel,
    card.isRookie ? "RC" : "",
    card.isAutograph ? "AUTO" : "",
    card.isGraded && card.gradingCompany ? `${card.gradingCompany} ${card.grade}` : "",
    offsetLabel,
  ].filter(Boolean);
  return bits.join(" ");
}

export async function getMockPriceEstimate(card) {
  const query = buildSearchQuery(card);
  const rand = mulberry32(seedFromString(query || "unknown card"));
  const base = estimateBasePrice(card, rand);

  const comps = [0, 1, 2, 3, 4].map((i) => {
    const jitter = 0.7 + rand() * 0.6; // +/- 30%
    const price = Math.max(1, base * jitter);
    const daysAgo = 1 + Math.floor(rand() * 45);
    const date = new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
    return {
      title: titleFor(card, i === 0 ? "" : `(comp ${i + 1})`),
      price: Number(price.toFixed(2)),
      date,
    };
  });

  const prices = comps.map((c) => c.price).sort((a, b) => a - b);
  const average = prices.reduce((a, b) => a + b, 0) / prices.length;

  return {
    source: "mock",
    query,
    average: Number(average.toFixed(2)),
    low: Number(prices[0].toFixed(2)),
    high: Number(prices[prices.length - 1].toFixed(2)),
    comps,
    verifyUrl: ebaySoldSearchUrl(query),
    disclaimer:
      "This is a simulated estimate for demo purposes (no live pricing API is configured). Click 'Check real eBay sold listings' to see actual comps.",
    fetchedAt: new Date().toISOString(),
  };
}
