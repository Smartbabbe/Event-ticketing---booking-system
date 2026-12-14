import { DomainError } from '../domain/errors.js';
import { openDatabase } from '../db/connection.js';

// Object spread in the booking service preserves this snapshot; JSON does not.
const ORIGINAL_SOLD = Symbol.for('event-ticketing.original-sold');

function mapEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    status: row.status,
    tiers: [],
  };
}

function mapTier(row, trackSold = false) {
  if (!row) return null;
  const tier = {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
  };
  if (trackSold) tier[ORIGINAL_SOLD] = row.sold;
  return tier;
}

function mapBooking(row) {
  if (!row) return null;
  const booking = {
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    eventId: row.event_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    createdAt: row.created_at,
  };
  if (row.paid_at !== null) booking.paidAt = row.paid_at;
  if (row.cancelled_at !== null) booking.cancelledAt = row.cancelled_at;
  return booking;
}

function mapPublicUser(row) {
  if (!row) return null;
  return { id: row.id, email: row.email, role: row.role };
}

function mapAuthUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
  };
}

export function createSqliteRepository(databasePath = process.env.DATABASE_PATH) {
  const database = openDatabase(databasePath);
  const findEvent = database.prepare('SELECT * FROM events WHERE id = ?');
  const findTier = database.prepare('SELECT * FROM ticket_tiers WHERE id = ?');
  const findBooking = database.prepare('SELECT * FROM bookings WHERE reference = ?');
  const ensureUser = database.prepare(
    'INSERT INTO users (id, role) VALUES (?, ?) ON CONFLICT(id) DO NOTHING',
  );
  const reserveSeats = database.prepare(
    'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
  );
  const releaseSeats = database.prepare(
    'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
  );

  function saveTier(tier) {
    const originalSold = tier[ORIGINAL_SOLD];
    if (typeof originalSold === 'number') {
      const change = tier.sold - originalSold;
      if (change > 0) {
        const result = reserveSeats.run(change, tier.id, change);
        if (result.changes !== 1) {
          throw new DomainError('SOLD_OUT', `Not enough seats left in "${tier.name}"`);
        }
        return mapTier(findTier.get(tier.id));
      }
      if (change < 0) {
        const quantity = -change;
        const result = releaseSeats.run(quantity, tier.id, quantity);
        if (result.changes !== 1) {
          throw new DomainError('SOLD_OUT', `Cannot release seats for "${tier.name}"`);
        }
        return mapTier(findTier.get(tier.id));
      }

      const result = database.prepare(`
        UPDATE ticket_tiers
        SET event_id = ?, name = ?, price_cents = ?, capacity = ?
        WHERE id = ?
      `).run(tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.id);
      if (result.changes !== 1) {
        throw new DomainError('NOT_FOUND', `Ticket tier not found: ${tier.id}`);
      }
      return mapTier(findTier.get(tier.id));
    }

    database.prepare(`
      INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        event_id = excluded.event_id,
        name = excluded.name,
        price_cents = excluded.price_cents,
        capacity = excluded.capacity,
        sold = excluded.sold
    `).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
    return mapTier(findTier.get(tier.id));
  }

  return {
    async createUser(user) {
      const result = database.prepare(`
        INSERT INTO users (id, email, password_hash, role)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(email) DO NOTHING
      `).run(user.id, user.email, user.passwordHash, user.role);
      if (result.changes !== 1) return null;
      return mapPublicUser(user);
    },

    async getUserByEmail(email) {
      const row = database.prepare(`
        SELECT id, email, password_hash, role FROM users WHERE email = ?
      `).get(email);
      return mapAuthUser(row);
    },

    async getUserById(id) {
      return mapPublicUser(database.prepare(
        'SELECT id, email, role FROM users WHERE id = ?',
      ).get(id));
    },

    async createEvent(event) {
      ensureUser.run(event.organizerId, 'organizer');
      database.prepare(`
        INSERT INTO events (id, organizer_id, title, city, venue, starts_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        event.id,
        event.organizerId,
        event.title,
        event.city,
        event.venue,
        event.startsAt,
        event.status,
      );
      return { ...event, tiers: (event.tiers ?? []).map((tier) => ({ ...tier })) };
    },

    async saveEvent(event) {
      const result = database.prepare(`
        UPDATE events
        SET organizer_id = ?, title = ?, city = ?, venue = ?, starts_at = ?, status = ?
        WHERE id = ?
      `).run(
        event.organizerId,
        event.title,
        event.city,
        event.venue,
        event.startsAt,
        event.status,
        event.id,
      );
      if (result.changes !== 1) {
        throw new DomainError('NOT_FOUND', `Event not found: ${event.id}`);
      }
      return { ...event, tiers: (event.tiers ?? []).map((tier) => ({ ...tier })) };
    },

    async getEvent(id) {
      return mapEvent(findEvent.get(id));
    },

    async listEvents() {
      return database.prepare('SELECT * FROM events').all().map(mapEvent);
    },

    async saveTier(tier) {
      return saveTier(tier);
    },

    async getTier(id) {
      return mapTier(findTier.get(id), true);
    },

    async listTiersByEvent(eventId) {
      return database.prepare('SELECT * FROM ticket_tiers WHERE event_id = ?')
        .all(eventId)
        .map(mapTier);
    },

    async saveBooking(booking) {
      ensureUser.run(booking.userId, 'attendee');
      database.prepare(`
        INSERT INTO bookings (
          id, reference, user_id, event_id, tier_id, quantity, amount_cents,
          status, created_at, paid_at, cancelled_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          reference = excluded.reference,
          user_id = excluded.user_id,
          event_id = excluded.event_id,
          tier_id = excluded.tier_id,
          quantity = excluded.quantity,
          amount_cents = excluded.amount_cents,
          status = excluded.status,
          created_at = excluded.created_at,
          paid_at = excluded.paid_at,
          cancelled_at = excluded.cancelled_at
      `).run(
        booking.id,
        booking.reference,
        booking.userId,
        booking.eventId,
        booking.tierId,
        booking.quantity,
        booking.amountCents,
        booking.status,
        booking.createdAt,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
      );
      return { ...booking };
    },

    async getBookingByReference(reference) {
      return mapBooking(findBooking.get(reference));
    },

    async listBookingsByUser(userId) {
      return database.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC')
        .all(userId)
        .map(mapBooking);
    },

    close() {
      database.close();
    },
  };
}
