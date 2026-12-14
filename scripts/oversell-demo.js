import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { mockPaymentGateway } from '../src/lib/mockPaymentGateway.js';

const ATTEMPT_COUNT = 50;

async function runRace(repository) {
  const events = createEventService(repository);
  const bookings = createBookingService(repository, mockPaymentGateway);
  const event = await events.createEvent({
    title: 'Last Seat Demo',
    city: 'Lagos',
    venue: 'Demo Hall',
    startsAt: '2027-03-20T18:00:00Z',
  }, 'demo-organizer');
  const tier = await events.addTier(event.id, {
    name: 'General',
    priceCents: 10000,
    capacity: 1,
  }, event.organizerId);
  await events.publishEvent(event.id, event.organizerId);

  const results = await Promise.allSettled(
    Array.from({ length: ATTEMPT_COUNT }, (_, index) =>
      bookings.createBooking({ tierId: tier.id, quantity: 1 }, `demo-attendee-${index}`)),
  );
  const successful = results.filter((result) => result.status === 'fulfilled');
  const soldOut = results.filter(
    (result) => result.status === 'rejected' && result.reason.code === 'SOLD_OUT',
  );
  const currentTier = await repository.getTier(tier.id);
  return { successful: successful.length, soldOut: soldOut.length, tier: currentTier };
}

const before = await runRace(createMemoryRepository());
const sqliteRepository = createSqliteRepository(':memory:');
let after;
try {
  after = await runRace(sqliteRepository);
} finally {
  sqliteRepository.close();
}

console.log('Build 4: in-memory read/check/save');
console.log(`  Bookings accepted: ${before.successful}/${ATTEMPT_COUNT}`);
console.log(`  Seats recorded as sold: ${before.tier.sold}/${before.tier.capacity}`);
console.log('  The counter lost concurrent updates even though every booking was accepted.');
console.log('Build 5: SQLite atomic reservation');
console.log(`  Bookings accepted: ${after.successful}/${ATTEMPT_COUNT}`);
console.log(`  SOLD_OUT responses: ${after.soldOut}`);
console.log(`  Seats sold: ${after.tier.sold}/${after.tier.capacity}`);

if (before.successful !== ATTEMPT_COUNT || after.successful !== 1
  || after.soldOut !== ATTEMPT_COUNT - 1 || after.tier.sold !== 1) {
  throw new Error('The overselling demonstration did not produce the expected results');
}
