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
    expiresAt: row.expires_at ?? null,
    cancelReason: row.cancel_reason ?? null,
    refundCents: row.refund_cents ?? null,
  };
  if (row.paid_at !== null) booking.paidAt = row.paid_at;
  if (row.cancelled_at !== null) booking.cancelledAt = row.cancelled_at;
  if (row.refunded_at !== null) booking.refundedAt = row.refunded_at;
  if (row.checked_in_at !== null) booking.checkedInAt = row.checked_in_at;
  return booking;
}

function mapWaitlistEntry(row) {
  if (!row) return null;
  const entry = {
    id: row.id,
    tierId: row.tier_id,
    userId: row.user_id,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.created_at,
    offerExpiresAt: row.offer_expires_at ?? null,
  };
  if (row.tier_name !== undefined) entry.tierName = row.tier_name;
  if (row.price_cents !== undefined) entry.priceCents = row.price_cents;
  if (row.event_id !== undefined) {
    entry.event = {
      id: row.event_id,
      title: row.event_title,
      startsAt: row.starts_at,
      city: row.city,
    };
  }
  return entry;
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
  const findWaitlistEntry = database.prepare('SELECT * FROM waitlist_entries WHERE id = ?');
  const findActiveWaitlistOffer = database.prepare(
    "SELECT * FROM waitlist_entries WHERE tier_id = ? AND status = 'offered'",
  );
  const ensureUser = database.prepare(
    'INSERT INTO users (id, role) VALUES (?, ?) ON CONFLICT(id) DO NOTHING',
  );
  const reserveSeats = database.prepare(
    'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
  );
  const releaseSeats = database.prepare(
    'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
  );

  function withImmediateTransaction(operation) {
    database.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      database.exec('COMMIT');
      return result;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  function persistBooking(booking) {
    ensureUser.run(booking.userId, 'attendee');
    database.prepare(`
      INSERT INTO bookings (
        id, reference, user_id, event_id, tier_id, quantity, amount_cents,
        status, created_at, paid_at, cancelled_at, expires_at, cancel_reason,
        refund_cents, refunded_at, checked_in_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        cancelled_at = excluded.cancelled_at,
        expires_at = excluded.expires_at,
        cancel_reason = excluded.cancel_reason,
        refund_cents = excluded.refund_cents,
        refunded_at = excluded.refunded_at,
        checked_in_at = excluded.checked_in_at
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
      booking.expiresAt ?? null,
      booking.cancelReason ?? null,
      booking.refundCents ?? null,
      booking.refundedAt ?? null,
      booking.checkedInAt ?? null,
    );
    return { ...booking };
  }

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

    async reserveSeats(tierId, quantity) {
      const result = reserveSeats.run(quantity, tierId, quantity);
      return result.changes === 1 ? mapTier(findTier.get(tierId)) : null;
    },

    async releaseSeats(tierId, quantity) {
      const result = releaseSeats.run(quantity, tierId, quantity);
      return result.changes === 1 ? mapTier(findTier.get(tierId)) : null;
    },

    async listTiersByEvent(eventId) {
      return database.prepare('SELECT * FROM ticket_tiers WHERE event_id = ?')
        .all(eventId)
        .map(mapTier);
    },

    async saveBooking(booking) {
      return persistBooking(booking);
    },

    async getBookingByReference(reference) {
      return mapBooking(findBooking.get(reference));
    },

    async compareAndSetBookingStatus(reference, expectedStatus, updates) {
      const result = database.prepare(`
        UPDATE bookings
        SET status = ?, paid_at = ?, cancelled_at = ?, expires_at = ?,
            cancel_reason = ?, refund_cents = ?, refunded_at = ?
        WHERE reference = ? AND status = ?
      `).run(
        updates.status,
        updates.paidAt ?? null,
        updates.cancelledAt ?? null,
        updates.expiresAt ?? null,
        updates.cancelReason ?? null,
        updates.refundCents ?? null,
        updates.refundedAt ?? null,
        reference,
        expectedStatus,
      );
      return result.changes === 1;
    },

    async markBookingCheckedIn(reference, eventId, checkedInAt) {
      const result = database.prepare(`
        UPDATE bookings
        SET status = 'checked_in', checked_in_at = ?
        WHERE reference = ? AND event_id = ? AND status = 'paid'
      `).run(checkedInAt, reference, eventId);
      return result.changes === 1;
    },

    async listPendingBookings() {
      return database.prepare("SELECT * FROM bookings WHERE status = 'pending'")
        .all()
        .map(mapBooking);
    },

    async listBookingsByUser(userId) {
      return database.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC')
        .all(userId)
        .map(mapBooking);
    },

    async createWaitlistEntry(entry) {
      const result = database.prepare(`
        INSERT INTO waitlist_entries (id, tier_id, user_id, quantity, status, created_at)
        VALUES (?, ?, ?, ?, 'waiting', ?)
        ON CONFLICT DO NOTHING
      `).run(entry.id, entry.tierId, entry.userId, entry.quantity, entry.createdAt);
      return result.changes === 1 ? mapWaitlistEntry(findWaitlistEntry.get(entry.id)) : null;
    },

    async getWaitlistEntry(id) {
      return mapWaitlistEntry(findWaitlistEntry.get(id));
    },

    async listWaitlistEntriesByTier(tierId) {
      return database.prepare(`
        SELECT * FROM waitlist_entries
        WHERE tier_id = ? AND status = 'waiting'
        ORDER BY created_at ASC, rowid ASC
      `).all(tierId).map(mapWaitlistEntry);
    },

    async getActiveWaitlistOfferByTier(tierId) {
      return mapWaitlistEntry(findActiveWaitlistOffer.get(tierId));
    },

    async reserveWaitlistOffer(entryId, offerExpiresAt) {
      return withImmediateTransaction(() => {
        const row = findWaitlistEntry.get(entryId);
        if (!row || row.status !== 'waiting') return null;
        if (findActiveWaitlistOffer.get(row.tier_id)) return null;
        const tier = findTier.get(row.tier_id);
        if (!tier || tier.sold + row.quantity > tier.capacity) return null;

        const reserved = reserveSeats.run(row.quantity, row.tier_id, row.quantity);
        if (reserved.changes !== 1) return null;
        const offered = database.prepare(`
          UPDATE waitlist_entries
          SET status = 'offered', offer_expires_at = ?
          WHERE id = ? AND status = 'waiting'
        `).run(offerExpiresAt, entryId);
        if (offered.changes !== 1) {
          throw new Error('Waitlist entry changed while reserving an offer');
        }
        return mapWaitlistEntry(findWaitlistEntry.get(entryId));
      });
    },

    async expireWaitlistOffer(entryId, now) {
      return withImmediateTransaction(() => {
        const entry = findWaitlistEntry.get(entryId);
        if (
          !entry
          || entry.status !== 'offered'
          || entry.offer_expires_at > now
        ) return null;
        const expired = database.prepare(`
          UPDATE waitlist_entries
          SET status = 'expired', offer_expires_at = NULL
          WHERE id = ? AND status = 'offered' AND offer_expires_at <= ?
        `).run(entryId, now);
        if (expired.changes !== 1) return null;
        const released = releaseSeats.run(entry.quantity, entry.tier_id, entry.quantity);
        if (released.changes !== 1) {
          throw new Error(`Could not release expired waitlist seats for ${entryId}`);
        }
        return mapWaitlistEntry(findWaitlistEntry.get(entryId));
      });
    },

    async acceptWaitlistOffer(entryId, userId, booking, now) {
      return withImmediateTransaction(() => {
        const entry = findWaitlistEntry.get(entryId);
        if (!entry || entry.user_id !== userId) return { status: 'not-found' };
        if (entry.status !== 'offered') {
          return { status: 'inactive', entry: mapWaitlistEntry(entry) };
        }
        if (entry.offer_expires_at <= now) {
          return { status: 'expired', entry: mapWaitlistEntry(entry) };
        }
        const accepted = database.prepare(`
          UPDATE waitlist_entries
          SET status = 'accepted', offer_expires_at = NULL
          WHERE id = ? AND user_id = ? AND status = 'offered'
            AND offer_expires_at > ?
        `).run(entryId, userId, now);
        if (accepted.changes !== 1) return { status: 'inactive', entry: mapWaitlistEntry(entry) };
        const savedBooking = persistBooking(booking);
        return { status: 'accepted', booking: savedBooking };
      });
    },

    async listExpiredWaitlistOffers(now) {
      return database.prepare(`
        SELECT * FROM waitlist_entries
        WHERE status = 'offered' AND offer_expires_at <= ?
        ORDER BY offer_expires_at ASC
      `).all(now).map(mapWaitlistEntry);
    },

    async listWaitlistOffersByUser(userId) {
      return database.prepare(`
        SELECT w.*, t.name AS tier_name, t.price_cents,
               e.id AS event_id, e.title AS event_title, e.starts_at, e.city
        FROM waitlist_entries AS w
        JOIN ticket_tiers AS t ON t.id = w.tier_id
        JOIN events AS e ON e.id = t.event_id
        WHERE w.user_id = ? AND w.status = 'offered'
        ORDER BY w.offer_expires_at ASC
      `).all(userId).map(mapWaitlistEntry);
    },

    close() {
      database.close();
    },
  };
}
