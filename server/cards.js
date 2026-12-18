import { encryptSecretsObject, decryptSecretsObject } from "./integrations.js";

export function normalizeCardDigits(raw) {
  return String(raw || "").replace(/\D/g, "");
}

export function isValidLuhn(digits) {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(digits) {
  const d = normalizeCardDigits(digits);
  if (/^4/.test(d)) return "Visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(d)) return "Mastercard";
  if (/^3[47]/.test(d)) return "Amex";
  if (/^62/.test(d)) return "UnionPay";
  if (/^6(?:011|5)/.test(d)) return "Discover";
  return "Card";
}

export function validateNewCardInput({ card_number, cardholder_name, exp_month, exp_year, cvv }) {
  const digits = normalizeCardDigits(card_number);
  if (!isValidLuhn(digits)) {
    return { valid: false, error: "Please enter a valid debit or credit card number." };
  }

  const holder = String(cardholder_name || "").trim();
  if (holder.length < 2 || holder.length > 80) {
    return { valid: false, error: "Cardholder name must be between 2 and 80 characters." };
  }

  const month = Number(exp_month);
  let year = Number(exp_year);
  if (year > 0 && year < 100) year += 2000;
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return { valid: false, error: "Expiry month must be between 01 and 12." };
  }
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (!Number.isInteger(year) || year < currentYear || year > currentYear + 25) {
    return { valid: false, error: "Please enter a valid expiry year." };
  }
  if (year === currentYear && month < currentMonth) {
    return { valid: false, error: "This card has already expired." };
  }

  if (cvv !== undefined && cvv !== null && String(cvv).trim() !== "") {
    const cleanCvv = normalizeCardDigits(cvv);
    if (cleanCvv.length < 3 || cleanCvv.length > 4) {
      return { valid: false, error: "CVV must be 3 or 4 digits (verified only, never stored)." };
    }
  }

  const brand = detectCardBrand(digits);
  const last4 = digits.slice(-4);

  return {
    valid: true,
    brand,
    last4,
    exp_month: month,
    exp_year: year,
    cardholder_name: holder,
    // Strictly encrypt PAN + cardholder name; CVV is NEVER persisted (PCI-DSS)
    encrypted_payload: encryptSecretsObject({
      card_number: digits,
      cardholder_name: holder,
    }),
  };
}

export function formatCardForOwner(row) {
  let cardholderName = "";
  try {
    const dec = decryptSecretsObject(row.encrypted_payload || {});
    cardholderName = String(dec.cardholder_name || "");
  } catch {
    // Keep empty cardholderName if payload cannot be decrypted
  }
  const last4 = String(row.last4 || "").trim().slice(-4);
  return {
    id: Number(row.id),
    brand: row.brand || "Card",
    last4,
    masked_number: `•••• •••• •••• ${last4}`,
    exp_month: Number(row.exp_month),
    exp_year: Number(row.exp_year),
    cardholder_name: cardholderName,
    is_default: Boolean(row.is_default),
    encrypted: true,
    created_at: row.created_at,
  };
}

// Admin / internal staff view: ONLY brand + last 4 digits — NEVER full number, expiry, holder, or ciphertext
export function formatCardForAdmin(row) {
  const last4 = String(row.last4 || "").trim().slice(-4);
  return {
    brand: row.brand || "Card",
    last4,
    masked_number: `•••• ${last4}`,
  };
}
