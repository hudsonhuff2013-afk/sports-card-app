import { buildSearchQuery } from "./buildQuery.js";
import { ebaySoldSearchUrl } from "./ebaySoldLink.js";

const EBAY_ENV = process.env.EBAY_ENV === "sandbox" ? "sandbox" : "production";
const OAUTH_HOST =
  EBAY_ENV === "sandbox" ? "https://api.sandbox.ebay.com" : "https://api.ebay.com";
const BROWSE_HOST = OAUTH_HOST;

let cachedToken = null; // { token, expiresAt }

async function getAppToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }
  const clientId = process.env.EBAY_CLIENT_ID;
  const clientSecret = process.env.EBAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw Object.assign(
      new Error("EBAY_CLIENT_ID / EBAY_CLIENT_SECRET are not set on the server."),
      { statusCode: 503 }
    );
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch(`${OAUTH_HOST}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope",
    }),
  });
  if (!res.ok) {
    throw new Error(`eBay OAuth failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  cachedToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cachedToken.token;
}

export async function isEbayConfigured() {
  return Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
}

// NOTE: eBay's public Browse API only exposes *active* listings, not sold
// history (sold/completed data requires an approved Marketplace Insights
// API partnership). We use active fixed-price listings as a proxy estimate
// and surface a direct link to eBay's sold-listings search so the user can
// sanity-check against real sold comps.
export async function getEbayPriceEstimate(card) {
  const query = buildSearchQuery(card);
  const token = await getAppToken();

  const params = new URLSearchParams({
    q: query,
    filter: "buyingOptions:{FIXED_PRICE}",
    sort: "price",
    limit: "10",
  });

  const res = await fetch(`${BROWSE_HOST}/buy/browse/v1/item_summary/search?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
    },
  });

  if (!res.ok) {
    throw new Error(`eBay Browse API failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const items = data.itemSummaries ?? [];
  const comps = items
    .filter((item) => item.price?.value)
    .map((item) => ({
      title: item.title,
      price: Number(item.price.value),
      url: item.itemWebUrl,
      condition: item.condition ?? null,
    }));

  if (comps.length === 0) {
    return {
      source: "ebay-active-listings",
      query,
      average: null,
      low: null,
      high: null,
      comps: [],
      verifyUrl: ebaySoldSearchUrl(query),
      disclaimer: "No active eBay listings matched this search. Try adjusting the card details.",
      fetchedAt: new Date().toISOString(),
    };
  }

  const prices = comps.map((c) => c.price).sort((a, b) => a - b);
  const average = prices.reduce((a, b) => a + b, 0) / prices.length;

  return {
    source: "ebay-active-listings",
    query,
    average: Number(average.toFixed(2)),
    low: Number(prices[0].toFixed(2)),
    high: Number(prices[prices.length - 1].toFixed(2)),
    comps,
    verifyUrl: ebaySoldSearchUrl(query),
    disclaimer:
      "Estimate is based on current active eBay listing prices (asking prices), not confirmed sold prices. Click 'Check real eBay sold listings' to compare against actual sales.",
    fetchedAt: new Date().toISOString(),
  };
}
