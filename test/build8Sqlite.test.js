import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { createClock } from '../src/lib/clock.js';
import { mockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { createSeatService } from '../src/services/seatService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';

test('SQLite CAS refunds once and the resulting waitlist offer holds seats', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-build8-'));
  const databasePath = path.join(directory, 'ticketing.db');
  let repository;

  try {
    repository = createSqliteRepository(databasePath);
    const clock = createClock('2027-01-01T00:00:00.000Z');
    await repository.createUser({
      id: 'waiter',
      email: 'waiter@example.test',
      passwordHash: 'test-hash',
      role: 'attendee',
    });
    const events = createEventService(repository);
    const event = await events.createEvent({
      title: 'Persistent Build 8 Event',
      city: 'Lagos',
      venue: 'Test Venue',
      startsAt: '2099-01-01T00:00:00.000Z',
    }, 'organizer');
    const tier = await events.addTier(event.id, {
      name: 'General',
      priceCents: 101,
      capacity: 1,
    }, event.organizerId);
    await events.publishEvent(event.id, event.organizerId);

    const seats = createSeatService(repository);
    const waitlist = createWaitlistService(repository, { clock });
    const bookings = createBookingService(repository, mockPaymentGateway, {
      clock,
      seatService: seats,
      waitlistService: waitlist,
    });
    const booking = await bookings.createBooking({ tierId: tier.id, quantity: 1 }, 'buyer');
    await bookings.payBooking(booking.reference, 'buyer');
    const queued = await waitlist.join({ tierId: tier.id, quantity: 1 }, 'waiter');

    const cancellations = await Promise.allSettled([
      bookings.cancelBooking(booking.reference, 'buyer'),
      bookings.cancelBooking(booking.reference, 'buyer'),
    ]);
    assert.equal(cancellations.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal((await repository.getBookingByReference(booking.reference)).status, 'refunded');
    assert.equal((await repository.getTier(tier.id)).sold, 1);
    assert.equal((await waitlist.listMyOffers('waiter'))[0].id, queued.id);

    const offeredBooking = await waitlist.acceptOffer(queued.id, 'waiter');
    assert.equal(offeredBooking.status, 'pending');
    assert.equal((await repository.getTier(tier.id)).sold, 1);
  } finally {
    repository?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('opening a Build 7 database adds Build 8 booking columns without replacing it', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-migration-'));
  const databasePath = path.join(directory, 'ticketing.db');
  let repository;
  let database;

  try {
    database = new DatabaseSync(databasePath);
    database.exec(`
      CREATE TABLE bookings (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        tier_id TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        amount_cents INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        paid_at TEXT,
        cancelled_at TEXT
      )
    `);
    database.close();
    database = null;

    repository = createSqliteRepository(databasePath);
    repository.close();
    repository = null;

    database = new DatabaseSync(databasePath);
    const columns = database.prepare('PRAGMA table_info(bookings)').all()
      .map((column) => column.name);
    assert.ok(columns.includes('expires_at'));
    assert.ok(columns.includes('cancel_reason'));
    assert.ok(columns.includes('refund_cents'));
    assert.ok(columns.includes('refunded_at'));
    assert.ok(columns.includes('checked_in_at'));
  } finally {
    repository?.close();
    database?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
