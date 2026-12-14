import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

// Every function here is PURE: it takes a list of event summaries in and gives a
// NEW list out. It never changes the list it was given.
//
// A summary looks like (see listEventSummaries in inventory.js):
// { id, title, city, venue, startsAt, status, minPriceCents, seatsLeft, tierCount }

// ---------- small helpers ----------

function requireArray(summaries) {
  if (!Array.isArray(summaries)) {
    throw new DomainError('VALIDATION', 'events must be an array');
  }
}

// "Not provided": undefined, null or an empty string (a blank form field).
const isBlank = (value) => value === undefined || value === null || value === '';

// Optional text criterion: returns trimmed lower-case text, or null if not provided.
function optionalText(value, field) {
  if (isBlank(value)) return null;
  if (typeof value !== 'string') {
    throw new DomainError('VALIDATION', `${field} must be a string`);
  }
  const text = value.trim().toLowerCase();
  return text === '' ? null : text;
}

// Is "2026-02-30" a real calendar day? Date.UTC rolls it over to 2 March,
// so we build the date and check that the numbers did not change.
function isRealCalendarDate(yyyyMmDd) {
  const [year, month, day] = yyyyMmDd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Turn a "from"/"to" criterion into milliseconds, or null if not provided.
// Accepts '2026-12-05' (date only) or a full ISO date-time.
// A date-only value means the WHOLE day (in UTC): a "from" starts at 00:00:00
// and a "to" ends at 23:59:59.999, so an event at 5 PM that day is included.
function optionalDateBound(value, field, endOfDay) {
  if (isBlank(value)) return null;
  const shape = /^(\d{4}-\d{2}-\d{2})(T.+)?$/.exec(typeof value === 'string' ? value : '');
  if (!shape || !isRealCalendarDate(shape[1])) {
    throw new DomainError('VALIDATION', `${field} must be a valid date like 2026-12-05`);
  }
  const dateOnly = shape[2] === undefined;
  const text = dateOnly ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` : value;
  const ms = Date.parse(text);
  if (Number.isNaN(ms)) {
    throw new DomainError('VALIDATION', `${field} must be a valid date like 2026-12-05`);
  }
  return ms;
}

// ---------- filter ----------

export function filterEvents(summaries, criteria = {}) {
  requireArray(summaries);
  const { q, city, from, to, maxPriceCents, onlyAvailable } = criteria;

  // Check EVERY criterion first, so bad input is rejected even if the list is empty.
  const needle = optionalText(q, 'q');
  const cityKey = optionalText(city, 'city');
  const fromMs = optionalDateBound(from, 'from', false);
  const toMs = optionalDateBound(to, 'to', true);

  let maxPrice = null;
  if (!isBlank(maxPriceCents)) {
    if (!Number.isInteger(maxPriceCents) || maxPriceCents < 0) {
      throw new DomainError('VALIDATION', 'maxPriceCents must be a whole number, 0 or more');
    }
    maxPrice = maxPriceCents;
  }

  if (onlyAvailable !== undefined && typeof onlyAvailable !== 'boolean') {
    throw new DomainError('VALIDATION', 'onlyAvailable must be true or false');
  }

  // Build a NEW array; the input is only read, never written.
  const result = [];
  for (const event of summaries) {
    // Text search: title OR venue contains the text, ignoring case.
    if (
      needle &&
      !event.title.toLowerCase().includes(needle) &&
      !event.venue.toLowerCase().includes(needle)
    ) continue;

    // City must match exactly (ignoring case): "lagos" matches "Lagos", not "Lagos Island".
    if (cityKey && event.city.toLowerCase() !== cityKey) continue;

    // Date range, inclusive at both ends.
    const startsAtMs = Date.parse(event.startsAt);
    if (fromMs !== null && startsAtMs < fromMs) continue;
    if (toMs !== null && startsAtMs > toMs) continue;

    // Price: compare with the cheapest tier. No tiers = no price = left out.
    if (maxPrice !== null) {
      if (event.minPriceCents === null || event.minPriceCents > maxPrice) continue;
    }

    // Only events that still have seats.
    if (onlyAvailable && event.seatsLeft <= 0) continue;

    result.push(event);
  }
  return result;
}

// ---------- sort ----------

// Compare two strings ignoring case. Returns -1, 0 or 1.
function compareText(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
}

// The tie-breaker used by every sort: title first, then id.
// "||" returns the first result that is not 0.
const byTitleThenId = (a, b) => compareText(a.title, b.title) || compareText(a.id, b.id);

const hasPrice = (event) => event.minPriceCents !== null && event.minPriceCents !== undefined;

const COMPARATORS = {
  // Earliest first. Date.parse turns the ISO string into a number we can subtract.
  date: (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || byTitleThenId(a, b),

  // Cheapest first. Events with no price go LAST.
  price: (a, b) => {
    if (!hasPrice(a) && hasPrice(b)) return 1;
    if (hasPrice(a) && !hasPrice(b)) return -1;
    if (hasPrice(a) && hasPrice(b) && a.minPriceCents !== b.minPriceCents) {
      return a.minPriceCents - b.minPriceCents;
    }
    return byTitleThenId(a, b);
  },

  // Most seats left first (b minus a flips the order).
  availability: (a, b) => b.seatsLeft - a.seatsLeft || byTitleThenId(a, b),
};

export function sortEvents(summaries, sortBy) {
  requireArray(summaries);
  // Object.hasOwn stops values like 'toString' from sneaking through.
  if (typeof sortBy !== 'string' || !Object.hasOwn(COMPARATORS, sortBy)) {
    throw new DomainError(
      'VALIDATION',
      `sortBy must be one of: ${Object.keys(COMPARATORS).join(', ')}`,
    );
  }
  return mergeSort(summaries, COMPARATORS[sortBy]);
}

// ---------- search = filter, then sort ----------

export function searchEvents(summaries, criteria = {}, sortBy = 'date') {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
