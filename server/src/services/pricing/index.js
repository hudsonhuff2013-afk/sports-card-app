import { getMockPriceEstimate } from "./mockProvider.js";
import { getEbayPriceEstimate, isEbayConfigured } from "./ebayProvider.js";
import { getTheCardApiPriceEstimate, isTheCardApiConfigured } from "./theCardApiProvider.js";

function resolveProviderName() {
  if (process.env.PRICE_PROVIDER === "ebay" || process.env.PRICE_PROVIDER === "thecardapi") {
    return process.env.PRICE_PROVIDER;
  }
  return "mock";
}

export async function getPriceEstimate(card) {
  const provider = resolveProviderName();

  if (provider === "thecardapi") {
    if (!isTheCardApiConfigured()) {
      throw Object.assign(
        new Error("PRICE_PROVIDER=thecardapi but THECARDAPI_KEY is missing."),
        { statusCode: 503 }
      );
    }
    return getTheCardApiPriceEstimate(card);
  }

  if (provider === "ebay") {
    if (!(await isEbayConfigured())) {
      throw Object.assign(
        new Error("PRICE_PROVIDER=ebay but EBAY_CLIENT_ID/EBAY_CLIENT_SECRET are missing."),
        { statusCode: 503 }
      );
    }
    return getEbayPriceEstimate(card);
  }

  return getMockPriceEstimate(card);
}

export function getActivePricingProviderName() {
  return resolveProviderName();
}
