import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStore, createEvent, addTier, publishEvent, bookTickets, cancelBooking,
  findBookingByReference, joinWaitlist, nextInWaitlist, waitlistSize, seatsLeft,
} from '../src/domain/inventory.js';

const fails = (code) => ({ name: 'DomainError', code });

// A published event with one tier of `capacity` seats at 500000 kobo each.
function setup(capacity = 3) {
  const store = createStore();
  const event = createEvent(store, {
    title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Landmark Centre', startsAt: '2027-03-20T18:00:00Z',
  });
  const tier = addTier(store, event.id, { name: 'General', priceCents: 500000, capacity });
  publishEvent(store, event.id);
  return { store, event, tier };
}

const book = (store, tier, quantity, attendee = 'Ada') =>
  bookTickets(store, { tierId: tier.id, attendee, quantity });

describe('S06: book tickets', () => {
  test('booking 2 of 3 seats makes a pending booking priced in whole cents, 1 seat left', () => {
    const { store, tier } = setup(3);
    const booking = book(store, tier, 2);
    assert.equal(booking.status, 'PENDING');
    assert.equal(booking.quantity, 2);
    assert.equal(booking.totalCents, 1000000);
    assert.ok(Number.isInteger(booking.totalCents));
    assert.equal(seatsLeft(tier), 1);
  });

  test('asking for 2 when 1 is left gives SOLD_OUT and changes nothing', () => {
    const { store, tier } = setup(3);
    book(store, tier, 2);
    const bookingsBefore = store.bookings.size;
    assert.throws(() => book(store, tier, 2, 'Bayo'), fails('SOLD_OUT'));
    assert.equal(seatsLeft(tier), 1);
    assert.equal(store.bookings.size, bookingsBefore);
  });

  test('a quantity of 0, negative, fractional or more than 10 gives VALIDATION', () => {
    const { store, tier } = setup(50);
    for (const quantity of [0, -1, 1.5, 11, '2', NaN, undefined]) {
      assert.throws(() => book(store, tier, quantity), fails('VALIDATION'));
    }
    assert.equal(seatsLeft(tier), 50);
    assert.equal(store.bookings.size, 0);
  });

  test('exactly 10 tickets is allowed', () => {
    const { store, tier } = setup(50);
    assert.equal(book(store, tier, 10).quantity, 10);
  });

  test('an unknown tier gives NOT_FOUND', () => {
    const { store } = setup();
    assert.throws(
      () => bookTickets(store, { tierId: 'nope', attendee: 'Ada', quantity: 1 }),
      fails('NOT_FOUND'),
    );
  });
});

describe('cancelling and finding bookings', () => {
  test('cancelling releases the seats', () => {
    const { store, tier } = setup(3);
    const booking = book(store, tier, 2);
    cancelBooking(store, booking.reference);
    assert.equal(seatsLeft(tier), 3);
    assert.equal(booking.status, 'CANCELLED');
  });

  test('cancelling twice gives ALREADY_CANCELLED and releases the seats only once', () => {
    const { store, tier } = setup(3);
    const booking = book(store, tier, 2);
    cancelBooking(store, booking.reference);
    assert.throws(() => cancelBooking(store, booking.reference), fails('ALREADY_CANCELLED'));
    assert.equal(seatsLeft(tier), 3);
  });

  test('cancelling an unknown reference gives NOT_FOUND', () => {
    const { store } = setup();
    assert.throws(() => cancelBooking(store, 'ZZZZ-ZZZZ'), fails('NOT_FOUND'));
  });

  test('a booking is found by its reference, ignoring case and spaces; unknown gives null', () => {
    const { store, tier } = setup();
    const booking = book(store, tier, 1);
    assert.equal(findBookingByReference(store, ` ${booking.reference.toLowerCase()} `), booking);
    assert.equal(findBookingByReference(store, 'ZZZZ-ZZZZ'), null);
    assert.throws(() => findBookingByReference(store, 42), fails('VALIDATION'));
  });
});

describe('waitlist', () => {
  test('you cannot join while enough seats are available (SEATS_AVAILABLE)', () => {
    const { store, tier } = setup(3);
    assert.throws(
      () => joinWaitlist(store, { tierId: tier.id, attendee: 'Bayo', quantity: 2 }),
      fails('SEATS_AVAILABLE'),
    );
  });

  test('people are served in the order they joined', () => {
    const { store, tier } = setup(1);
    const ada = book(store, tier, 1);
    const first = joinWaitlist(store, { tierId: tier.id, attendee: 'Bayo', quantity: 1 });
    const second = joinWaitlist(store, { tierId: tier.id, attendee: 'Dara', quantity: 1 });
    assert.equal(first.position, 1);
    assert.equal(second.position, 2);
    assert.equal(waitlistSize(store, tier.id), 2);
    cancelBooking(store, ada.reference);
    assert.equal(nextInWaitlist(store, tier.id).attendee, 'Bayo');
  });

  test('an empty waitlist has nobody next', () => {
    const { store, tier } = setup();
    assert.equal(nextInWaitlist(store, tier.id), null);
    assert.equal(waitlistSize(store, tier.id), 0);
  });

  test('joining with a bad quantity gives VALIDATION', () => {
    const { store, tier } = setup(1);
    book(store, tier, 1);
    assert.throws(
      () => joinWaitlist(store, { tierId: tier.id, attendee: 'Bayo', quantity: 0 }),
      fails('VALIDATION'),
    );
  });
});
