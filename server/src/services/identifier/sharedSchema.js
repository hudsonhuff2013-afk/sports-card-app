// Shared field list both identifier providers (Claude, Gemini) fill in from
// a card photo. Keeping one definition means adding a field only needs to
// happen in one place, and the two providers can't quietly drift apart.
export const CARD_FIELDS = [
  { name: "sport", type: "string", description: "e.g. Baseball, Basketball, Football, Hockey, Soccer, Pokemon/TCG" },
  { name: "playerName", type: "string", description: "" },
  { name: "year", type: "string", description: "Card year, e.g. 2023" },
  { name: "brand", type: "string", description: "e.g. Topps, Panini, Upper Deck" },
  { name: "setName", type: "string", description: "e.g. Chrome, Prizm, Select" },
  { name: "cardNumber", type: "string", description: "e.g. #150, RC-12" },
  { name: "parallel", type: "string", description: "Parallel/insert/variant, as a SHORT tag only (e.g. 'Refractor', 'Gold /50', 'Orange /25') -- never a full sentence or description. Empty string if base card. Put any uncertainty about it (hard-to-read serial number, guessed color, etc.) in notes instead." },
  { name: "isRookie", type: "boolean", description: "" },
  { name: "isAutograph", type: "boolean", description: "" },
  { name: "isRelic", type: "boolean", description: "True if the card has a patch/jersey/relic swatch piece." },
  { name: "isGraded", type: "boolean", description: "" },
  { name: "gradingCompany", type: "string", description: "e.g. PSA, BGS, SGC. Empty string if ungraded." },
  { name: "grade", type: "string", description: "e.g. 10, 9.5. Empty string if ungraded." },
  { name: "confidence", type: "string", description: "high, medium, or low" },
  { name: "notes", type: "string", description: "Anything uncertain or worth flagging to the user." },
];

export const IDENTIFY_PROMPT =
  "These are photo(s) of a sports/trading card -- the front, and if a second image is given, the back. " +
  "The back often has the set name, card number, and print run that aren't visible on the front, so use both images together. " +
  "Identify as many details as you can read from the card. " +
  "If a field isn't visible or applicable, use an empty string (or false for booleans) rather than guessing.";
