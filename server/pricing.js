export function calculateDiscount({ subtotal, type, value }) {
  const safeSubtotal = Number.isSafeInteger(subtotal) ? Math.max(0, subtotal) : 0;
  const safeValue = Number.isSafeInteger(value) ? Math.max(0, value) : 0;
  if (type === "percent") {
    return Math.min(safeSubtotal, Math.round((safeSubtotal * Math.min(90, safeValue)) / 100));
  }
  if (type === "fixed") {
    return Math.min(safeSubtotal, safeValue);
  }
  return 0;
}
