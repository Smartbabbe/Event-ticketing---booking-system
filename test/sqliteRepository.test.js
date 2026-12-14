import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { mockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';

test('events, tiers and bookings persist after reopening the SQLite database', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-sqlite-'));
  const databasePath = path.join(directory, 'ticketing.db');
  let repository;

  try {
    repository = createSqliteRepository(databasePath);
    const events = createEventService(repository);
    const event = await events.createEvent({
      title: 'Persistent Event',
      city: 'Abuja',
      venue: 'Test Arena',
      startsAt: '2027-03-20T18:00:00Z',
    }, 'organizer');
    const tier = await events.addTier(event.id, {
      name: 'General',
      priceCents: 12000,
      capacity: 2,
    }, event.organizerId);
    await events.publishEvent(event.id, event.organizerId);
    const bookings = createBookingService(repository, mockPaymentGateway);
    const booking = await bookings.createBooking(
      { tierId: tier.id, quantity: 1 },
      'attendee',
    );

    repository.close();
    repository = createSqliteRepository(databasePath);

    const [persistedEvent] = await repository.listEvents();
    const persistedTier = await repository.getTier(tier.id);
    const persistedBooking = await repository.getBookingByReference(booking.reference);
    assert.equal(persistedEvent.id, event.id);
    assert.equal(persistedEvent.status, 'PUBLISHED');
    assert.equal(persistedTier.sold, 1);
    assert.equal(persistedBooking.userId, 'attendee');
    assert.equal(persistedBooking.status, 'pending');
  } finally {
    repository?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('authenticated users persist their password hash without exposing it in public user data', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-users-'));
  const databasePath = path.join(directory, 'ticketing.db');
  let repository;

  try {
    repository = createSqliteRepository(databasePath);
    const passwordHash = await hashPassword('correct-horse-42');
    const created = await repository.createUser({
      id: 'auth-user',
      email: 'auth@example.test',
      passwordHash,
      role: 'attendee',
    });
    assert.deepEqual(created, {
      id: 'auth-user',
      email: 'auth@example.test',
      role: 'attendee',
    });
    repository.close();
    repository = createSqliteRepository(databasePath);

    const authUser = await repository.getUserByEmail('auth@example.test');
    assert.equal(await verifyPassword('correct-horse-42', authUser.passwordHash), true);
    assert.deepEqual(await repository.getUserById('auth-user'), created);
    assert.equal(await repository.createUser({
      id: 'another-auth-user',
      email: 'auth@example.test',
      passwordHash,
      role: 'attendee',
    }), null);
  } finally {
    repository?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
