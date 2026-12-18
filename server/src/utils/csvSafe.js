/**
 * Spreadsheet / CSV formula-injection neutralization helpers (BACKEND_ARCHITECTURE.md §9.1).
 */

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralize spreadsheet formula-injection payloads in a single cell value.
 * Preserves numeric and boolean primitives; prefixes dangerous string prefixes with `'`.
 *
 * @param {unknown} value
 * @returns {string|number|boolean}
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "number") {
    return Number.isNaN(value) ? "" : value;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }

  const str = String(value);
  return FORMULA_PREFIX_REGEX.test(str) ? `'${str}` : str;
}

/**
 * Sanitize every cell in an array or plain-object row for safe CSV/Excel export.
 *
 * @template T
 * @param {T} row
 * @returns {T}
 */
function sanitizeCsvRow(row) {
  if (Array.isArray(row)) {
    return row.map((cell) => sanitizeCsvCell(cell));
  }

  if (row && typeof row === "object") {
    const sanitized = {};
    for (const [key, val] of Object.entries(row)) {
      sanitized[key] = sanitizeCsvCell(val);
    }
    return sanitized;
  }

  return sanitizeCsvCell(row);
}

module.exports = {
  sanitizeCsvCell,
  sanitizeCsvRow,
};
