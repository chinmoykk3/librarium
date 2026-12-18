/**
 * ISBN-10 and ISBN-13 normalization and check-digit validation utilities.
 */

/**
 * Strip hyphens/spaces and uppercase any trailing 'x' check digit.
 *
 * @param {string|number|null|undefined} raw
 * @returns {string}
 */
function normalizeIsbn(raw) {
  if (raw === null || raw === undefined) return "";
  return String(raw).replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Validate ISBN-10 format and modulo-11 check digit.
 *
 * @param {string} raw
 * @returns {boolean}
 */
function isValidIsbn10(raw) {
  const normalized = normalizeIsbn(raw);
  if (!/^\d{9}[\dX]$/.test(normalized)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = normalized[i];
    const value = ch === "X" ? 10 : Number(ch);
    sum += (10 - i) * value;
  }

  return sum % 11 === 0;
}

/**
 * Validate ISBN-13 format and modulo-10 weighted check digit.
 *
 * @param {string} raw
 * @returns {boolean}
 */
function isValidIsbn13(raw) {
  const normalized = normalizeIsbn(raw);
  if (!/^\d{13}$/.test(normalized)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 13; i += 1) {
    const digit = Number(normalized[i]);
    sum += digit * (i % 2 === 0 ? 1 : 3);
  }

  return sum % 10 === 0;
}

/**
 * Convert a valid ISBN-10 to its equivalent 978-prefixed ISBN-13.
 *
 * @param {string} isbn10
 * @returns {string|null}
 */
function isbn10ToIsbn13(isbn10) {
  const normalized = normalizeIsbn(isbn10);
  if (!isValidIsbn10(normalized)) return null;

  const core = `978${normalized.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${core}${checkDigit}`;
}

/**
 * Convert a 978-prefixed valid ISBN-13 to its equivalent ISBN-10 (if possible).
 *
 * @param {string} isbn13
 * @returns {string|null}
 */
function isbn13ToIsbn10(isbn13) {
  const normalized = normalizeIsbn(isbn13);
  if (!isValidIsbn13(normalized) || !normalized.startsWith("978")) {
    return null;
  }

  const core = normalized.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += (10 - i) * Number(core[i]);
  }
  const remainder = (11 - (sum % 11)) % 11;
  const check = remainder === 10 ? "X" : String(remainder);
  return `${core}${check}`;
}

/**
 * Validate and normalize an ISBN-10 or ISBN-13 input.
 *
 * @param {string|number|null|undefined} raw
 * @returns {{
 *   valid: boolean,
 *   format: 'ISBN-10'|'ISBN-13'|null,
 *   normalized: string,
 *   isbn10: string|null,
 *   isbn13: string|null,
 *   error?: string
 * }}
 */
function validateIsbn(raw) {
  const normalized = normalizeIsbn(raw);
  if (!normalized) {
    return {
      valid: false,
      format: null,
      normalized: "",
      isbn10: null,
      isbn13: null,
      error: "ISBN is required",
    };
  }

  if (normalized.length === 10 && isValidIsbn10(normalized)) {
    return {
      valid: true,
      format: "ISBN-10",
      normalized,
      isbn10: normalized,
      isbn13: isbn10ToIsbn13(normalized),
    };
  }

  if (normalized.length === 13 && isValidIsbn13(normalized)) {
    return {
      valid: true,
      format: "ISBN-13",
      normalized,
      isbn10: isbn13ToIsbn10(normalized),
      isbn13: normalized,
    };
  }

  return {
    valid: false,
    format: null,
    normalized,
    isbn10: null,
    isbn13: null,
    error: "Invalid ISBN-10 or ISBN-13 check digit or format",
  };
}

module.exports = {
  normalizeIsbn,
  isValidIsbn10,
  isValidIsbn13,
  validateIsbn,
};
