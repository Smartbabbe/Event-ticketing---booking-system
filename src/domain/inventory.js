import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

export const MAX_TICKETS_PER_BOOKING = 10;
const MAX_PRICE_CENTS = 100_000_000; // keeps price * quantity a safe integer

// ---------- validation helpers ----------

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('VALIDATION', `${field} must be a non-empty string`);
  }
  return value.trim();
}

function requireInteger(value, field, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new DomainError(
      'VALIDATION',
      `${field} must be a whole number from ${min} to ${max}`,
    );
  }
  return value;
}

// ---------- store ----------

// The "database" for Build 1: Maps keyed by id (or reference) so every
// lookup is O(1).
export function createStore() {
  return {
    events: new Map(), // eventId -> event
    tiers: new Map(), // tierId -> tier
    bookings: new Map(), // bookingId -> booking
    bookingsByReference: new Map(), // reference -> booking
    waitlists: new Map(), // tierId -> Queue of waitlist entries
  };
}

function getEvent(store, eventId) {
  const event = store.events.get(eventId);
  if (!event) throw new DomainError('NOT_FOUND', `Event not found: ${eventId}`);
  return event;
}

function getTier(store, tierId) {
  const tier = store.tiers.get(tierId);
  if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier not found: ${tierId}`);
  return tier;
}

export function seatsLeft(tier) {
  return tier.capacity - tier.sold;
}

// ---------- events and tiers ----------

// Create an event. It starts as a DRAFT: hidden from the public list
// until publishEvent is called.
export function createEvent(store, { title, city, venue, startsAt }) {
  const cleanTitle = requireText(title, 'title');
  const cleanCity = requireText(city, 'city');
  const cleanVenue = requireText(venue, 'venue');
  // Turn the text into a Date object so we can check it is a real date.
  const date = new Date(startsAt);
  // getTime() is NaN for an invalid date such as 'garbage'.
  if (typeof startsAt !== 'string' || Number.isNaN(date.getTime())) {
    throw new DomainError('VALIDATION', 'startsAt must be a valid date string');
  }
  const event = {
    id: newId(),
    title: cleanTitle,
    city: cleanCity,
    venue: cleanVenue,
    startsAt: date.toISOString(), // one standard date format
    status: 'DRAFT',              // 'DRAFT' or 'PUBLISHED'
    tiers: [],                    // the event's tiers go here
  };
  // Save the event so it can be found later by its id.
  store.events.set(event.id, event);
  return event;
}

export function addTier(store, eventId, { name, priceCents, capacity }) {
  const event = getEvent(store, eventId);
  const tier = {
    id: newId(),
    eventId: event.id,
    name: requireText(name, 'tier name'),
    priceCents: requireInteger(priceCents, 'priceCents', 0, MAX_PRICE_CENTS),
    capacity: requireInteger(capacity, 'capacity', 1, 1_000_000),
    sold: 0,
  };
  event.tiers.push(tier);
  store.tiers.set(tier.id, tier);
  return tier;
}

// ---------- publishing and listing ----------

// Make an event public. An event with no ticket tiers has nothing to sell,
// so it cannot be published. Publishing an already published event does nothing.
export function publishEvent(store, eventId) {
  const event = getEvent(store, eventId);
  if (event.tiers.length === 0) {
    throw new DomainError('INVALID_STATE', 'Cannot publish an event with no ticket tiers');
  }
  event.status = 'PUBLISHED';
  return event;
}

// Take an event off the public list (back to DRAFT).
export function unpublishEvent(store, eventId) {
  const event = getEvent(store, eventId);
  event.status = 'DRAFT';
  return event;
}

// A flat, read-only picture of an event, ready for searching and sorting.
function summarizeEvent(event) {
  let minPriceCents = null; // null = no tiers, so no price
  let seats = 0;
  for (const tier of event.tiers) {
    if (minPriceCents === null || tier.priceCents < minPriceCents) {
      minPriceCents = tier.priceCents; // keep the cheapest tier's price
    }
    seats += seatsLeft(tier); // add up seats left across all tiers
  }
  return {
    id: event.id,
    title: event.title,
    city: event.city,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    minPriceCents,
    seatsLeft: seats,
    tierCount: event.tiers.length,
  };
}

// List events as summaries. By default only PUBLISHED events (the public list).
// Pass { publishedOnly: false } to include drafts (for organizers).
export function listEventSummaries(store, { publishedOnly = true } = {}) {
  const summaries = [];
  for (const event of store.events.values()) {
    if (publishedOnly && event.status !== 'PUBLISHED') continue;
    summaries.push(summarizeEvent(event));
  }
  return summaries;
}

// ---------- bookings ----------

// All checks happen BEFORE anything is changed, so a failed booking
// leaves the store exactly as it was.
export function bookTickets(store, { tierId, attendee, quantity }) {
  const tier = getTier(store, tierId);
  const name = requireText(attendee, 'attendee');
  requireInteger(quantity, 'quantity', 1, MAX_TICKETS_PER_BOOKING);

  if (seatsLeft(tier) < quantity) {
    throw new DomainError(
      'SOLD_OUT',
      `Only ${seatsLeft(tier)} seat(s) left in "${tier.name}", you asked for ${quantity}`,
    );
  }

  let reference = newReference();
  while (store.bookingsByReference.has(reference)) reference = newReference();

  const booking = {
    id: newId(),
    reference,
    eventId: tier.eventId,
    tierId: tier.id,
    attendee: name,
    quantity,
    totalCents: tier.priceCents * quantity,
    status: 'PENDING', // becomes CONFIRMED once paid (Build 4)
    createdAt: new Date().toISOString(),
  };

  tier.sold += quantity;
  store.bookings.set(booking.id, booking);
  store.bookingsByReference.set(booking.reference, booking);
  return booking;
}

// O(1): one Map lookup, no matter how many bookings exist.
// Returns the booking, or null if the reference is unknown.
export function findBookingByReference(store, reference) {
  if (typeof reference !== 'string') {
    throw new DomainError('VALIDATION', 'reference must be a string');
  }
  return store.bookingsByReference.get(reference.trim().toUpperCase()) ?? null;
}

export function cancelBooking(store, reference) {
  const booking = findBookingByReference(store, reference);
  if (!booking) {
    throw new DomainError('NOT_FOUND', `No booking with reference ${reference}`);
  }
  if (booking.status === 'CANCELLED') {
    throw new DomainError('ALREADY_CANCELLED', `Booking ${booking.reference} is already cancelled`);
  }
  const tier = getTier(store, booking.tierId);
  tier.sold -= booking.quantity; // seats released exactly once
  booking.status = 'CANCELLED';
  booking.cancelledAt = new Date().toISOString();
  return booking;
}

// ---------- waitlist ----------

// You can only wait for seats that are not there: if enough seats are
// free for this request, you should book instead.
export function joinWaitlist(store, { tierId, attendee, quantity }) {
  const tier = getTier(store, tierId);
  const name = requireText(attendee, 'attendee');
  requireInteger(quantity, 'quantity', 1, MAX_TICKETS_PER_BOOKING);

  if (seatsLeft(tier) >= quantity) {
    throw new DomainError(
      'SEATS_AVAILABLE',
      `${seatsLeft(tier)} seat(s) are available: book them instead of joining the waitlist`,
    );
  }

  let queue = store.waitlists.get(tier.id);
  if (!queue) {
    queue = new Queue();
    store.waitlists.set(tier.id, queue);
  }
  const entry = {
    id: newId(),
    tierId: tier.id,
    attendee: name,
    quantity,
    joinedAt: new Date().toISOString(),
  };
  const position = queue.enqueue(entry);
  return { ...entry, position };
}

// Who is first in line for this tier? (null if nobody is waiting)
export function nextInWaitlist(store, tierId) {
  getTier(store, tierId);
  return store.waitlists.get(tierId)?.peek() ?? null;
}

export function waitlistSize(store, tierId) {
  getTier(store, tierId);
  return store.waitlists.get(tierId)?.size ?? 0;
}
