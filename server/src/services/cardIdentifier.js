import Anthropic from "@anthropic-ai/sdk";

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const IDENTIFY_TOOL = {
  name: "record_card_details",
  description: "Record the identified details of a sports trading card from a photo.",
  input_schema: {
    type: "object",
    properties: {
      sport: { type: "string", description: "e.g. Baseball, Basketball, Football, Hockey, Soccer, Pokemon/TCG" },
      playerName: { type: "string" },
      year: { type: "string", description: "Card year, e.g. 2023" },
      brand: { type: "string", description: "e.g. Topps, Panini, Upper Deck" },
      setName: { type: "string", description: "e.g. Chrome, Prizm, Select" },
      cardNumber: { type: "string", description: "e.g. #150, RC-12" },
      parallel: { type: "string", description: "Parallel/insert/variant, e.g. Refractor, Gold /50, Silver Prizm. Empty string if base card." },
      isRookie: { type: "boolean" },
      isAutograph: { type: "boolean" },
      isGraded: { type: "boolean" },
      gradingCompany: { type: "string", description: "e.g. PSA, BGS, SGC. Empty string if ungraded." },
      grade: { type: "string", description: "e.g. 10, 9.5. Empty string if ungraded." },
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      notes: { type: "string", description: "Anything uncertain or worth flagging to the user." },
    },
    required: [
      "sport", "playerName", "year", "brand", "setName", "cardNumber",
      "parallel", "isRookie", "isAutograph", "isGraded", "gradingCompany",
      "grade", "confidence", "notes",
    ],
  },
};

export function isIdentifierConfigured() {
  return Boolean(anthropic);
}

export async function identifyCardFromImage({ base64, mediaType }) {
  if (!anthropic) {
    throw Object.assign(
      new Error("ANTHROPIC_API_KEY is not set on the server. Add it to server/.env to enable photo identification."),
      { statusCode: 503 }
    );
  }

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 1024,
    tools: [IDENTIFY_TOOL],
    tool_choice: { type: "tool", name: "record_card_details" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: mediaType, data: base64 },
          },
          {
            type: "text",
            text:
              "This is a photo of a sports/trading card. Identify as many details as you can read from the card itself (front and/or back). Use the record_card_details tool to report your findings. If a field isn't visible or applicable, use an empty string (or false for booleans) rather than guessing.",
          },
        ],
      },
    ],
  });

  const toolUse = message.content.find((block) => block.type === "tool_use");
  if (!toolUse) {
    throw new Error("Claude did not return structured card details.");
  }
  return toolUse.input;
}
