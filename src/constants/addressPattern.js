export const ADDRESS_PATTERN_HINT =
  "Examples: House/Flat #, Street/Block/Sector, Area/Society, or Chak/Village/Mohalla + nearby landmark";

const STYLE_LABELS = {
  urban_planned: "Urban society / sector address",
  apartment_commercial: "Apartment / office / plaza address",
  mohalla_traditional: "Mohalla / gali / bazaar address",
  rural_village: "Village / chak / P.O. address",
  po_box_cantt: "P.O. Box / Cantt address",
  general: "General delivery address",
};

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?92|0)?\s*3\d{2}[-\s]?\d{7}\b/;
const SECTOR_RE = /\b[efghi]-?\d{1,2}(?:\/\d{1,2})?\b/i;

const HOUSE_OR_UNIT_RE =
  /\b(house|h\.?\s*#?|makan|kothi|villa|bungalow|plot|flat|apt|apartment|suite|office|shop|cabin|room|floor|fl|basement|mezzanine|dera|haveli|quarter|qtr|unit)\b|\b\d{1,5}[a-z]?(\/\d{1,4})?\b/i;

const APARTMENT_COMMERCIAL_RE =
  /\b(flat|apt|apartment|suite|office|shop|floor|plaza|tower|arcade|heights|residency|center|centre|mall|market|markaz|building|bldg|basement|mezzanine)\b/i;

const MOHALLA_RE =
  /\b(mohalla|muhalla|mohallah|gali|kucha|kocha|abadi|chowk|bazaar|bazar|pucka|pura|mandi|darwaza|kalan|khurd)\b/i;

const RURAL_RE =
  /\b(chak|village|vill|gaon|pind|mouza|mauza|basti|dhok|tehsil|teh|dist|district|p\.?o\.?\s*box?|post\s+office|union\s+council|uc)\b/i;

const PO_BOX_RE = /\b(p\.?\s*o\.?\s*box|po\s+box|cantt|cantonment|c\/o)\b/i;

const URBAN_SOCIETY_RE =
  /\b(dha|defence|bahria|johar|gulberg|model\s+town|clifton|pechs|wapda|askari|valencia|cavalry|shadman|samanabad|township|garden\s+town|iqbal\s+town|faisal\s+town|north\s+nazimabad|gulshan|nazimabad|korangi|malir|phase|sector|block|blk|scheme|society|housing|enclave|colony|extension|ext|avenue|khayaban|shahrah|road|rd|street|st)\b/i;

const LANDMARK_RE =
  /\b(near|opp|opposite|behind|beside|next\s+to|front\s+of|infront|adj|adjacent|masjid|mosque|imambargah|school|college|university|uni|hospital|clinic|bank|petrol\s+pump|pso|shell|total|park|ground|stop|bus\s+stop|adda|more|mor|pull|bridge|chungi|phatak|chowk|plaza|market|mall|tower|gate|roundabout|expo)\b/i;

const STRONG_APARTMENT_RE =
  /\b(flat|apt|apartment|suite|office|shop|floor|cabin|basement|mezzanine)\b/i;

export function detectPakistanAddressStyle(raw) {
  const value = String(raw || "").trim();
  if (PO_BOX_RE.test(value)) return "po_box_cantt";
  if (RURAL_RE.test(value)) return "rural_village";
  if (STRONG_APARTMENT_RE.test(value)) return "apartment_commercial";
  if (MOHALLA_RE.test(value)) return "mohalla_traditional";
  if (URBAN_SOCIETY_RE.test(value) || SECTOR_RE.test(value)) return "urban_planned";
  if (APARTMENT_COMMERCIAL_RE.test(value)) return "apartment_commercial";
  return "general";
}

/**
 * Optional 5-digit Pakistan postal code validator.
 * Blank is valid because couriers route primarily on City + Area/Sector.
 */
export function validatePakistanPostalCode(raw) {
  const value = String(raw || "").trim();
  if (!value) return { valid: true, optional: true };
  return {
    valid: /^\d{5}$/.test(value),
    optional: false,
  };
}

/**
 * Flexible Pakistan delivery address validator grounded in TCS, Leopards,
 * PostEx, Daraz, and Pakistan Post conventions.
 *
 * Accepts urban societies/sectors (without requiring commas), flats/plazas,
 * mohalla/gali/chowk, rural chak/village/P.O., and P.O. Box/Cantt addresses.
 * Rejects email-only or no-letter inputs and warns if a phone number is pasted.
 */
export function validateAddressPattern(raw) {
  const value = String(raw || "").trim();
  if (!value) {
    return {
      valid: false,
      level: "error",
      style: "general",
      styleLabel: STYLE_LABELS.general,
      missing: ["House/Flat/Makan or Village/Chak", "Street/Area/Block"],
      warnings: [],
    };
  }

  const hasLetters = /[a-z]/i.test(value);
  if (!hasLetters) {
    return {
      valid: false,
      level: "error",
      style: "general",
      styleLabel: STYLE_LABELS.general,
      missing: ["Area/street name in words (numbers alone cannot be delivered)"],
      warnings: [],
    };
  }

  if (EMAIL_RE.test(value)) {
    return {
      valid: false,
      level: "error",
      style: "general",
      styleLabel: STYLE_LABELS.general,
      missing: ["Remove email address from delivery address"],
      warnings: [],
    };
  }

  const warnings = [];
  if (PHONE_RE.test(value)) {
    warnings.push("Phone number should go in the Phone field, not inside the address.");
  }

  const style = detectPakistanAddressStyle(value);
  const words = value.split(/[\s,;/]+/).filter((w) => w.length >= 2);
  const commaParts = value.split(",").map((p) => p.trim()).filter((p) => p.length >= 2);

  const hasUnitOrNumber = HOUSE_OR_UNIT_RE.test(value) || SECTOR_RE.test(value);
  const hasAreaOrContext =
    URBAN_SOCIETY_RE.test(value) ||
    MOHALLA_RE.test(value) ||
    RURAL_RE.test(value) ||
    PO_BOX_RE.test(value) ||
    APARTMENT_COMMERCIAL_RE.test(value) ||
    SECTOR_RE.test(value) ||
    LANDMARK_RE.test(value) ||
    commaParts.length >= 2;

  const missing = [];
  if (value.length < 8 || words.length < 2) {
    missing.push("More detail (e.g. area, street, or nearby landmark)");
  }
  if (!hasAreaOrContext) {
    missing.push("Area / Block / Sector / Mohalla / Village");
  }
  if (!hasUnitOrNumber && style !== "rural_village" && style !== "po_box_cantt" && !LANDMARK_RE.test(value)) {
    missing.push("House/Flat/Shop # or nearby landmark");
  }

  const isComplete = missing.length === 0 && warnings.length === 0;
  return {
    valid: missing.length === 0,
    level: missing.length > 0 ? "warning" : warnings.length > 0 ? "warning" : "good",
    style,
    styleLabel: STYLE_LABELS[style] || STYLE_LABELS.general,
    missing,
    warnings,
    isComplete,
    parts: commaParts.length || words.length,
  };
}
