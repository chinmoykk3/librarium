/**
 * Holiday- and Sunday-aware circulation date policy helpers.
 */

const MS_PER_DAY = 86400000;
const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;

/**
 * Normalize a Date, 'YYYY-MM-DD' string, or ISO string to a UTC midnight epoch timestamp.
 * Handles both UTC midnight Dates (e.g. new Date('2026-12-18')) and local midnight Dates
 * returned by mysql2 DATE columns without off-by-one timezone shifts.
 *
 * @param {string|Date} input
 * @returns {number} UTC midnight timestamp in ms
 */
function toUtcDayMs(input) {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error("Invalid date");
    }
    const isUtcMidnight =
      input.getUTCHours() === 0 &&
      input.getUTCMinutes() === 0 &&
      input.getUTCSeconds() === 0 &&
      input.getUTCMilliseconds() === 0;

    if (isUtcMidnight) {
      return Date.UTC(
        input.getUTCFullYear(),
        input.getUTCMonth(),
        input.getUTCDate(),
      );
    }

    const isLocalMidnight =
      input.getHours() === 0 &&
      input.getMinutes() === 0 &&
      input.getSeconds() === 0 &&
      input.getMilliseconds() === 0;

    if (isLocalMidnight) {
      return Date.UTC(
        input.getFullYear(),
        input.getMonth(),
        input.getDate(),
      );
    }

    return Date.UTC(
      input.getUTCFullYear(),
      input.getUTCMonth(),
      input.getUTCDate(),
    );
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    const match = ISO_DATE_PREFIX_RE.exec(trimmed);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      return Date.UTC(year, month - 1, day);
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return Date.UTC(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth(),
        parsed.getUTCDate(),
      );
    }
  }

  throw new Error(`Invalid date value: ${String(input)}`);
}

/**
 * Format a UTC midnight timestamp (ms) as 'YYYY-MM-DD'.
 *
 * @param {number} utcMs
 * @returns {string}
 */
function formatUtcDate(utcMs) {
  const d = new Date(utcMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Normalize an iterable/Set/array of holiday dates (strings, Dates, or { holiday_date } rows)
 * into a Set of 'YYYY-MM-DD' strings.
 *
 * @param {Iterable<string|Date|{holiday_date: string|Date}>} [holidayDates]
 * @returns {Set<string>}
 */
function normalizeHolidaySet(holidayDates) {
  const set = new Set();
  if (!holidayDates) return set;

  for (const entry of holidayDates) {
    if (!entry) continue;
    const raw =
      typeof entry === "object" && !(entry instanceof Date) && "holiday_date" in entry
        ? entry.holiday_date
        : entry;
    if (!raw) continue;
    try {
      set.add(formatUtcDate(toUtcDayMs(raw)));
    } catch {
      // Ignore malformed holiday entries
    }
  }
  return set;
}

/**
 * Check if a UTC midnight timestamp falls on Sunday or a library holiday.
 *
 * @param {number} utcMs
 * @param {Set<string>} holidaySet
 * @returns {boolean}
 */
function isClosedDay(utcMs, holidaySet) {
  const dayOfWeek = new Date(utcMs).getUTCDay();
  if (dayOfWeek === 0) return true; // Sunday
  return holidaySet.has(formatUtcDate(utcMs));
}

/**
 * Calculate the due date ('YYYY-MM-DD') starting from `startDate` + `loanDays`.
 * If the resulting due date falls on a Sunday or a holiday in `holidayDates`,
 * advances forward day-by-day to the next open day.
 *
 * @param {string|Date} startDate
 * @param {number} loanDays
 * @param {Iterable<string|Date|{holiday_date: string|Date}>} [holidayDates=[]]
 * @returns {string} 'YYYY-MM-DD'
 */
function calculateDueDate(startDate, loanDays = 14, holidayDates = []) {
  const startMs = toUtcDayMs(startDate || new Date());
  const days = Math.max(0, Math.floor(Number(loanDays) || 0));
  const holidaySet = normalizeHolidaySet(holidayDates);

  let dueMs = startMs + days * MS_PER_DAY;
  let guard = 0;
  while (isClosedDay(dueMs, holidaySet) && guard < 366) {
    dueMs += MS_PER_DAY;
    guard += 1;
  }

  return formatUtcDate(dueMs);
}

/**
 * Calculate billable late days between `dueDate` and `asOfDate`.
 * Counts each calendar day strictly after `dueDate` up to and including `asOfDate`
 * that is NOT a Sunday and NOT in `holidayDates`, then subtracts `graceDays` (floored at 0).
 *
 * @param {string|Date} dueDate
 * @param {string|Date} [asOfDate=new Date()]
 * @param {number} [graceDays=0]
 * @param {Iterable<string|Date|{holiday_date: string|Date}>} [holidayDates=[]]
 * @returns {number}
 */
function calculateBillableLateDays(
  dueDate,
  asOfDate = new Date(),
  graceDays = 0,
  holidayDates = [],
) {
  if (!dueDate) return 0;

  const dueMs = toUtcDayMs(dueDate);
  const asOfMs = toUtcDayMs(asOfDate || new Date());
  if (asOfMs <= dueMs) {
    return 0;
  }

  const holidaySet = normalizeHolidaySet(holidayDates);
  const grace = Math.max(0, Math.floor(Number(graceDays) || 0));

  let openLateDays = 0;
  for (let cursorMs = dueMs + MS_PER_DAY; cursorMs <= asOfMs; cursorMs += MS_PER_DAY) {
    if (!isClosedDay(cursorMs, holidaySet)) {
      openLateDays += 1;
    }
  }

  return Math.max(0, openLateDays - grace);
}

module.exports = {
  calculateDueDate,
  calculateBillableLateDays,
};
