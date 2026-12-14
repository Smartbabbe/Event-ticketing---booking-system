import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { createMaintenanceJob } from '../src/jobs/maintenance.js';
import { createClock } from '../src/lib/clock.js';
import { BOOKING_HOLD_MS, WAITLIST_OFFER_HOLD_MS } from '../src/lib/durations.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSeatService } from '../src/services/seatService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const INITIAL_TIME = '2027-01-01T00:00:00.000Z';

async function fixture({ startAfterMs = 10 * DAY_MS, capacity = 1 } = {}) {
  const clock = createClock(INITIAL_TIME);
  const repository = createMemoryRepository();
  const events = createEventService(repository);
  const event = await events.createEvent({
    title: 'Build 8 Event',
    city: 'Lagos',
    venue: 'Test Venue',
    startsAt: new Date(clock.now().getTime() + startAfterMs).toISOString(),
  }, 'organizer');
  const tier = await events.addTier(event.id, {
    name: 'General',
    priceCents: 101,
    capacity,
  }, event.organizerId);
  await events.publishEvent(event.id, event.organizerId);

  const refunds = [];
  const paymentGateway = {
    async charge() {
      return { status: 'success' };
    },
    async refund(request) {
      refunds.push(request);
      return { status: 'success', amountCents: request.amountCents };
    },
  };
  const seatService = createSeatService(repository);
  const waitlistService = createWaitlistService(repository, { clock });
  const bookingService = createBookingService(repository, paymentGateway, {
    clock,
    seatService,
    waitlistService,
  });
  return {
    clock,
    repository,
    tier,
    waitlistService,
    bookingService,
    paymentGateway,
    refunds,
  };
}

test('paid cancellation uses a status CAS and releases seats and refunds only once', async () => {
  const { repository, tier, bookingService, refunds } = await fixture();
  const booking = await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'attendee');
  await bookingService.payBooking(booking.reference, 'attendee');
  assert.deepEqual(await bookingService.previewCancellation(booking.reference, 'attendee'), {
    refundCents: 101,
  });

  const results = await Promise.allSettled([
    bookingService.cancelBooking(booking.reference, 'attendee'),
    bookingService.cancelBooking(booking.reference, 'attendee'),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].amountCents, 101);
  assert.equal((await repository.getTier(tier.id)).sold, 0);
  assert.deepEqual(await bookingService.previewCancellation(booking.reference, 'attendee'), {
    refundCents: 101,
  });
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'refunded');
});

test('a paid cancellation inside two days releases seats with no refund', async () => {
  const { repository, tier, bookingService, refunds } = await fixture({
    startAfterMs: 2 * DAY_MS - 60 * 60 * 1000,
  });
  const booking = await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'attendee');
  await bookingService.payBooking(booking.reference, 'attendee');

  const cancelled = await bookingService.cancelBooking(booking.reference, 'attendee');
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.refundCents, 0);
  assert.equal(refunds[0].amountCents, 0);
  assert.equal((await repository.getTier(tier.id)).sold, 0);
});

test('waitlist offers are FIFO, hold their seats, and pass on after expiry', async () => {
  const {
    clock,
    repository,
    tier,
    bookingService,
    waitlistService,
  } = await fixture();
  const original = await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'buyer');
  const first = await waitlistService.join({ tierId: tier.id, quantity: 1 }, 'first');
  clock.advance(1);
  await waitlistService.join({ tierId: tier.id, quantity: 1 }, 'second');

  await bookingService.cancelBooking(original.reference, 'buyer');
  const firstOffer = (await waitlistService.listMyOffers('first'))[0];
  assert.equal(firstOffer.id, first.id);
  assert.equal((await waitlistService.listMyOffers('second')).length, 0);
  assert.equal((await repository.getTier(tier.id)).sold, 1);

  const maintenance = createMaintenanceJob({ repository, clock });
  clock.advance(WAITLIST_OFFER_HOLD_MS);
  assert.deepEqual(await maintenance.run(), { bookingsExpired: 0, offersExpired: 1 });
  assert.equal((await waitlistService.listMyOffers('first')).length, 0);
  const secondOffer = (await waitlistService.listMyOffers('second'))[0];
  assert.ok(secondOffer);
  assert.equal((await repository.getTier(tier.id)).sold, 1);

  const accepted = await waitlistService.acceptOffer(secondOffer.id, 'second');
  assert.equal(accepted.status, 'pending');
  assert.equal(accepted.userId, 'second');
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});

test('accepting after an offer deadline returns OFFER_EXPIRED and advances the queue', async () => {
  const { clock, tier, bookingService, waitlistService } = await fixture();
  const original = await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'buyer');
  const first = await waitlistService.join({ tierId: tier.id, quantity: 1 }, 'first');
  await waitlistService.join({ tierId: tier.id, quantity: 1 }, 'second');
  await bookingService.cancelBooking(original.reference, 'buyer');
  const [offer] = await waitlistService.listMyOffers('first');
  clock.advance(WAITLIST_OFFER_HOLD_MS);

  await assert.rejects(
    waitlistService.acceptOffer(offer.id, 'first'),
    { code: 'OFFER_EXPIRED' },
  );
  assert.equal((await waitlistService.listMyOffers('first')).length, 0);
  assert.equal((await waitlistService.listMyOffers('second')).length, 1);
  assert.equal((await waitlistService.listMyOffers('second'))[0].status, 'offered');
  assert.equal(first.id, offer.id);
});

test('waitlist rejects available tiers and duplicate active entries', async () => {
  const { tier, repository, waitlistService, bookingService } = await fixture();
  await assert.rejects(
    waitlistService.join({ tierId: tier.id, quantity: 1 }, 'attendee'),
    { code: 'NOT_SOLD_OUT' },
  );
  await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'buyer');
  await waitlistService.join({ tierId: tier.id, quantity: 1 }, 'attendee');
  await assert.rejects(
    waitlistService.join({ tierId: tier.id, quantity: 1 }, 'attendee'),
    { code: 'ALREADY_ON_WAITLIST' },
  );
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});

test('maintenance expires an unpaid hold and payment reports BOOKING_EXPIRED', async () => {
  const { clock, repository, tier, bookingService } = await fixture();
  const booking = await bookingService.createBooking({ tierId: tier.id, quantity: 1 }, 'attendee');
  const maintenance = createMaintenanceJob({ repository, clock });
  clock.advance(BOOKING_HOLD_MS);

  assert.deepEqual(await maintenance.run(), { bookingsExpired: 1, offersExpired: 0 });
  const expired = await repository.getBookingByReference(booking.reference);
  assert.equal(expired.status, 'cancelled');
  assert.equal(expired.cancelReason, 'expired');
  assert.equal((await repository.getTier(tier.id)).sold, 0);
  await assert.rejects(
    bookingService.payBooking(booking.reference, 'attendee'),
    { code: 'BOOKING_EXPIRED' },
  );
  assert.deepEqual(await maintenance.run(), { bookingsExpired: 0, offersExpired: 0 });
  assert.equal((await repository.getTier(tier.id)).sold, 0);
});
