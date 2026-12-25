import { CARD_FIELDS, IDENTIFY_PROMPT } from "./sharedSchema.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: Object.fromEntries(
    CARD_FIELDS.map(({ name, type, description }) => [
      name,
      { type: type.toUpperCase(), description },
    ])
  ),
  required: CARD_FIELDS.map((f) => f.name),
};

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function identifyWithGemini({ images }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const res = await fetch(`${API_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            ...images.map(({ base64, mediaType }) => ({ inlineData: { mimeType: mediaType, data: base64 } })),
            { text: IDENTIFY_PROMPT },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini request failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini did not return structured card details.");
  }
  return JSON.parse(text);
}
