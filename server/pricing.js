export function calculateDiscount({
  subtotal,
  eligibleSubtotal,
  type,
  value,
  maxDiscountAmount = null,
}) {
  const safeSubtotal = Number.isSafeInteger(subtotal) ? Math.max(0, subtotal) : 0;
  const safeEligible =
    eligibleSubtotal !== undefined && eligibleSubtotal !== null
      ? Number.isSafeInteger(eligibleSubtotal)
        ? Math.min(safeSubtotal, Math.max(0, eligibleSubtotal))
        : 0
      : safeSubtotal;
  const safeValue = Number.isSafeInteger(value) ? Math.max(0, value) : 0;
  const safeCap =
    maxDiscountAmount !== null &&
    maxDiscountAmount !== undefined &&
    Number.isSafeInteger(maxDiscountAmount) &&
    maxDiscountAmount > 0
      ? maxDiscountAmount
      : null;

  if (type === "percent") {
    const raw = Math.round((safeEligible * Math.min(90, safeValue)) / 100);
    const capped = safeCap !== null ? Math.min(raw, safeCap) : raw;
    return Math.min(safeEligible, capped);
  }
  if (type === "fixed") {
    const capped = safeCap !== null ? Math.min(safeValue, safeCap) : safeValue;
    return Math.min(safeEligible, capped);
  }
  return 0;
}
