import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAddressPattern,
  validatePakistanPostalCode,
} from "../src/constants/addressPattern.js";

test("accepts urban planned society & sector addresses (with or without commas)", () => {
  const cases = [
    "House 14-B, Street 5 Block J2, Johar Town, near Expo Centre",
    "House 12 Street 5 F-7/2 Islamabad",
    "Plot 44-C Block 6 PECHS",
    "House 9, Lane 3, DHA Phase 6",
    "Bungalow 12 Bahria Town Phase 4",
  ];
  for (const addr of cases) {
    const res = validateAddressPattern(addr);
    assert.equal(res.valid, true, `Expected valid: ${addr} -> ${JSON.stringify(res)}`);
    assert.equal(res.style, "urban_planned");
  }
});

test("accepts apartment, flat, office, plaza and commercial addresses", () => {
  const cases = [
    "Flat 304, 3rd Floor, Al-Rehman Plaza, Main Boulevard Gulberg",
    "Office 12 2nd Floor Arfa Software Tower Ferozepur Road",
    "Shop 7-B Hafeez Centre Gulberg III",
  ];
  for (const addr of cases) {
    const res = validateAddressPattern(addr);
    assert.equal(res.valid, true, `Expected valid: ${addr} -> ${JSON.stringify(res)}`);
    assert.equal(res.style, "apartment_commercial");
  }
});

test("accepts traditional mohalla, gali, chowk and bazaar addresses", () => {
  const cases = [
    "Makan 4 Gali 2 Mohalla Islam Pura near Bilal Masjid",
    "Kucha 7 Bazaar Shah Alam Chowk",
    "House 18 Mohalla Qazi Wala",
  ];
  for (const addr of cases) {
    const res = validateAddressPattern(addr);
    assert.equal(res.valid, true, `Expected valid: ${addr} -> ${JSON.stringify(res)}`);
    assert.equal(res.style, "mohalla_traditional");
  }
});

test("accepts rural chak, village, mouza and P.O. addresses", () => {
  const cases = [
    "Chak 103 JB Tehsil Faisalabad",
    "Village Dera Gujran, P.O. Kot Lakhpat",
    "Mouza Rampur Near Main Adda",
  ];
  for (const addr of cases) {
    const res = validateAddressPattern(addr);
    assert.equal(res.valid, true, `Expected valid: ${addr} -> ${JSON.stringify(res)}`);
    assert.equal(res.style, "rural_village");
  }
});

test("accepts P.O. Box and Cantt addresses", () => {
  const res = validateAddressPattern("PO Box 45 Cantt");
  assert.equal(res.valid, true);
  assert.equal(res.style, "po_box_cantt");
});

test("rejects invalid addresses (empty, numbers only, email in address)", () => {
  assert.equal(validateAddressPattern("").valid, false);
  assert.equal(validateAddressPattern("12345678").level, "error");
  assert.equal(validateAddressPattern("user@example.com").level, "error");
  assert.equal(validateAddressPattern("House 5 user@example.com Johar Town").level, "error");
});

test("warns when phone number is pasted inside delivery address", () => {
  const res = validateAddressPattern("House 12 Street 5 Johar Town 03001234567");
  assert.equal(res.valid, true);
  assert.equal(res.warnings.length, 1);
  assert.equal(res.level, "warning");
});

test("postal code validator treats blank as optional and checks 5 digits", () => {
  assert.equal(validatePakistanPostalCode("").valid, true);
  assert.equal(validatePakistanPostalCode("54770").valid, true);
  assert.equal(validatePakistanPostalCode("4400").valid, false);
  assert.equal(validatePakistanPostalCode("ABCDE").valid, false);
});
