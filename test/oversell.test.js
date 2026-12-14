import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { mockPaymentGateway } from '../src/lib/mockPaymentGateway.js';

test('50 simultaneous SQLite bookings for the last seat produce one winner', async () => {
  const repository = createSqliteRepository(':memory:');
  try {
    const events = createEventService(repository);
    const event = await events.createEvent({
      title: 'One Seat Left',
      city: 'Lagos',
      venue: 'Test Hall',
      startsAt: '2027-03-20T18:00:00Z',
    }, 'organizer');
    const tier = await events.addTier(event.id, {
      name: 'General',
      priceCents: 10000,
      capacity: 1,
    }, event.organizerId);
    await events.publishEvent(event.id, event.organizerId);
    const bookings = createBookingService(repository, mockPaymentGateway);

    const results = await Promise.allSettled(
      Array.from({ length: 50 }, (_, index) =>
        bookings.createBooking({ tierId: tier.id, quantity: 1 }, `attendee-${index}`)),
    );
    const successful = results.filter((result) => result.status === 'fulfilled');
    const soldOut = results.filter(
      (result) => result.status === 'rejected' && result.reason.code === 'SOLD_OUT',
    );
    const currentTier = await repository.getTier(tier.id);

    assert.equal(successful.length, 1);
    assert.equal(soldOut.length, 49);
    assert.equal(currentTier.sold, 1);
    assert.ok(currentTier.sold <= currentTier.capacity);
  } finally {
    repository.close();
  }
});
