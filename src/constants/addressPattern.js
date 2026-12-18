export const ADDRESS_PATTERN_HINT =
  "Format: House/Flat #, Street/Block, Area/Society, Nearby Landmark";

/**
 * Validates that a Pakistan shipping address includes enough structured parts
 * (house/flat number, street/block, area/society) so courier dispatch succeeds
 * on the first attempt without needing manual WhatsApp follow-up.
 */
export function validateAddressPattern(raw) {
  const value = String(raw || "").trim();
  if (!value) {
    return { valid: false, missing: ["house/flat #", "street/block", "area/society"], parts: 0 };
  }

  const hasHouseOrNumber = /\b(house|flat|apt|apartment|plot|shop|office|suite|floor|h\.?\s*#?\d|\d+[a-z]?)\b/i.test(value);
  const parts = value
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  const hasCommaStructure = parts.length >= 2;
  const hasLandmarkHint = parts.length >= 3 || /\b(near|opp|opposite|behind|beside|next to|chowk|plaza|masjid|mosque|school|park|market|road|rd|block|sector|phase|town|colony|society|johar|dha|bahria|gulberg|model|clifton)\b/i.test(value);

  const missing = [];
  if (!hasHouseOrNumber) missing.push("House/Flat #");
  if (!hasCommaStructure) missing.push("Street/Block (use commas)");
  if (!hasLandmarkHint) missing.push("Area/Landmark");

  return {
    valid: missing.length === 0 && value.length >= 12,
    missing,
    parts: parts.length,
  };
}
