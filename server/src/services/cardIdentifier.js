import { isAnthropicConfigured, identifyWithAnthropic } from "./identifier/anthropicIdentifier.js";
import { isGeminiConfigured, identifyWithGemini } from "./identifier/geminiIdentifier.js";

// Prefers whichever provider is explicitly configured. If both keys happen
// to be set, IDENTIFIER_PROVIDER picks one; otherwise it auto-detects from
// whichever API key is present (Gemini first, since it's the free option).
function resolveProviderName() {
  if (process.env.IDENTIFIER_PROVIDER === "anthropic" || process.env.IDENTIFIER_PROVIDER === "gemini") {
    return process.env.IDENTIFIER_PROVIDER;
  }
  if (isGeminiConfigured()) return "gemini";
  if (isAnthropicConfigured()) return "anthropic";
  return null;
}

export function isIdentifierConfigured() {
  return resolveProviderName() !== null;
}

export function getActiveIdentifierProviderName() {
  return resolveProviderName() ?? "none";
}

export async function identifyCardFromImage({ base64, mediaType }) {
  const provider = resolveProviderName();

  if (provider === "gemini") {
    return identifyWithGemini({ base64, mediaType });
  }

  if (provider === "anthropic") {
    return identifyWithAnthropic({ base64, mediaType });
  }

  throw Object.assign(
    new Error(
      "No card-identification API key is set on the server. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to enable photo identification."
    ),
    { statusCode: 503 }
  );
}
