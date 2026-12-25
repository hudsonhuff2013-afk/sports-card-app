import Anthropic from "@anthropic-ai/sdk";
import { CARD_FIELDS, IDENTIFY_PROMPT } from "./sharedSchema.js";

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const IDENTIFY_TOOL = {
  name: "record_card_details",
  description: "Record the identified details of a sports trading card from a photo.",
  input_schema: {
    type: "object",
    properties: Object.fromEntries(
      CARD_FIELDS.map(({ name, type, description }) => [name, { type, description }])
    ),
    required: CARD_FIELDS.map((f) => f.name),
  },
};

export function isAnthropicConfigured() {
  return Boolean(anthropic);
}

export async function identifyWithAnthropic({ images }) {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-5-6",
    max_tokens: 1024,
    tools: [IDENTIFY_TOOL],
    messages: [
      {
        role: "user",
        content: [
          ...images.map(({ base64, mediaType }) => ({
            type: "image",
            source: { type: "base64", media_type: mediaType, data: base64 },
          })),
          {
            type: "text",
            text: `${IDENTIFY_PROMPT} Always call the record_card_details tool with your findings.`,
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
