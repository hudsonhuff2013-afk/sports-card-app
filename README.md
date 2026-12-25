# CardVault — Sports Card Collection Tracker

Upload a photo of a sports card, let Claude's vision model read the player/year/set/parallel details off the card, and get a price estimate built from comparable listings.

## Structure

- `server/` — Express API. Handles photo upload, card identification (Claude vision), pricing lookups, and storage (flat JSON file at `server/src/data/cards.json`, no external DB needed).
- `client/` — React (Vite) frontend. Upload flow, collection grid with total value, and a per-card detail page with price comps.

## Setup

```bash
cd server
cp .env.example .env
# edit .env and set ANTHROPIC_API_KEY=sk-ant-...
npm install
npm run dev     # http://localhost:4000
```

```bash
cd client
npm install
npm run dev     # http://localhost:5173
```

Open http://localhost:5173, click **+ Add Card**, and upload a photo.

## About pricing

eBay does not give most developers access to historical **sold** listing data directly — that requires an approved Marketplace Insights API partnership. This app ships with three pricing providers, selected via `PRICE_PROVIDER` in `server/.env`:

- **`thecardapi`** (recommended) — uses [The Card API](https://www.thecardapi.com/), a free (no credit card) third-party service that returns real completed sale prices (mostly sourced from eBay sold transactions). To enable:
  1. Get a free API key at https://www.thecardapi.com/
  2. Set `THECARDAPI_KEY` and `PRICE_PROVIDER=thecardapi` in `server/.env`
- **`mock`** (default if nothing else is configured) — generates a deterministic, realistic-looking estimate from the card's attributes (rookie/auto/numbered parallel/grade all affect the price) so the full app works out of the box with no API keys.
- **`ebay`** — uses eBay's official, free Browse API to pull current *active* listing prices as a proxy estimate (not confirmed sales, but real market data). To enable:
  1. Create a free app at https://developer.ebay.com/my/keys
  2. Set `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, and `PRICE_PROVIDER=ebay` in `server/.env`

Every card detail page also has a **"Check real eBay sold listings"** link that opens eBay's actual sold/completed search for that exact card, regardless of which provider is active.

To add another pricing source later, add a new file in `server/src/services/pricing/` that exports a `get*PriceEstimate(card)` function returning `{ source, query, average, low, high, comps, verifyUrl, disclaimer, fetchedAt }`, and wire it into `server/src/services/pricing/index.js`.

## Notes

- Without `ANTHROPIC_API_KEY` set, the identify step will return a clear error — the rest of the app (manual entry, pricing, collection) still works.
- Uploaded images are stored in `server/uploads/`.
