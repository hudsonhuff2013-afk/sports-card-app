import Anthropic from "@anthropic-ai/sdk";

const anthropic = process.env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }) : null;

function buildTool(requireSameParallel) {
  return {
    name: "record_visual_matches",
    description: requireSameParallel
      ? "Record which numbered candidate photos show the same specific card design and parallel (color/pattern) as the reference photo."
      : "Record which numbered candidate photos show the same underlying card product/template as the reference photo, regardless of parallel color.",
    input_schema: {
      type: "object",
      properties: {
        matchingIndices: {
          type: "array",
          items: { type: "integer" },
          description: requireSameParallel
            ? "The 1-based index of every candidate photo that shows the same set/insert design AND the same parallel (color/pattern) as the reference photo. A different serial number, condition, or photo angle/lighting within the same parallel still counts as a match. A different color, different insert/set, or a different product line does not."
            : "The 1-based index of every candidate photo that shows the same underlying set/insert design (card template, layout, branding) as the reference photo, even if it's a different parallel color or print run. A genuinely different product line (different branding/template entirely) does not count, even if it features the same player.",
        },
      },
      required: ["matchingIndices"],
    },
  };
}

export function isVisualMatchConfigured() {
  return Boolean(anthropic);
}

// The Claude API applies a much stricter per-image size limit (max 3000px on
// either side) once a single request carries more than 20 images total, and
// a full-resolution phone photo routinely exceeds that. Capping candidates
// here keeps the reference photo plus candidates at 20 total so it's never
// silently downgraded into that stricter limit and rejected outright.
const MAX_CANDIDATES = 19;

// Text search alone can't tell a genuine coincidence (a different product
// that happens to share a player and print run) from a true match, because
// it only ever sees words, never the card itself. When we have real photos
// to compare -- the user's own card photo, and thumbnail photos thecardapi
// already returns for each sold listing -- a vision check can look at the
// actual cards and confirm the design/parallel actually matches, the same
// way the user would by eye. This is reserved for the looser-matched tiers
// (crossSet, broad) where the search query dropped the set name and a text
// match is at its least trustworthy; the exact/set tiers already keep the
// set name in the query, which is strong enough evidence on its own.
//
// requireSameParallel controls how strict the comparison is: true (used for
// the crossSet tier) demands the same parallel color/pattern too, since that
// tier's whole premise is "same specific parallel, different set name".
// false (used for the broad tier) only demands the same underlying card
// product/template, since broad is explicitly a looser "any parallel of
// this player" search by design -- requiring an exact color match there
// would defeat its purpose and reject comps it's supposed to allow.
//
// Returns null (not an empty array) when verification can't run at all --
// no reference photo, no candidate thumbnails, or no API key configured --
// so the caller can tell "couldn't check" apart from "checked, zero
// matched" and fall back to trusting the text match rather than silently
// discarding every comp because a check never happened.
export async function filterCompsByVisualMatch(referenceImageUrl, comps, { requireSameParallel = true } = {}) {
  if (!anthropic || !referenceImageUrl || !/^https?:\/\//.test(referenceImageUrl)) return null;
  const candidates = comps.filter((c) => c.imageUrl && /^https?:\/\//.test(c.imageUrl)).slice(0, MAX_CANDIDATES);
  if (candidates.length === 0) return null;

  const content = [
    { type: "text", text: "Reference photo -- this is the card being priced:" },
    { type: "image", source: { type: "url", url: referenceImageUrl } },
    {
      type: "text",
      text: requireSameParallel
        ? "Candidate photos below, each from a different real sold listing found by a text search that may or may not actually be the same card. For each, judge whether it shows the same set/insert design and the same parallel (same color/pattern) as the reference photo above."
        : "Candidate photos below, each from a different real sold listing found by a broad text search that may or may not actually be the same product. For each, judge whether it shows the same underlying card product/template (same set/insert design and branding) as the reference photo above -- a different parallel color or print run is fine, but a genuinely different product is not.",
    },
    ...candidates.flatMap((c, i) => [
      { type: "text", text: `Candidate ${i + 1} (listing title: "${c.title}"):` },
      { type: "image", source: { type: "url", url: c.imageUrl } },
    ]),
    {
      type: "text",
      text: "Call record_visual_matches with the indices (1-based, matching the candidate numbers above) of every candidate that matches.",
    },
  ];

  let message;
  try {
    message = await anthropic.messages.create({
      model: "claude-sonnet-5-6",
      max_tokens: 512,
      tools: [buildTool(requireSameParallel)],
      messages: [{ role: "user", content }],
    });
  } catch {
    return null;
  }

  const toolUse = message.content.find((block) => block.type === "tool_use");
  if (!toolUse) return null;
  const matchingIndices = new Set(toolUse.input.matchingIndices ?? []);
  return candidates.filter((_, i) => matchingIndices.has(i + 1));
}
