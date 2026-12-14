function copyEvent(event) {
  if (event === null) return null;
  return {
    ...event,
    tiers: (event.tiers ?? []).map((tier) => ({ ...tier })),
  };
}

function copyRecord(record) {
  return record === null ? null : { ...record };
}

export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const bookingIdsByReference = new Map();
  const waitlistEntries = new Map();
  const users = new Map();
  const userIdsByEmail = new Map();

  return {
    async createUser(user) {
      if (userIdsByEmail.has(user.email)) return null;
      const saved = copyRecord(user);
      users.set(saved.id, saved);
      userIdsByEmail.set(saved.email, saved.id);
      return { id: saved.id, email: saved.email, role: saved.role };
    },

    async getUserByEmail(email) {
      const id = userIdsByEmail.get(email);
      return copyRecord(id === undefined ? null : users.get(id));
    },

    async getUserById(id) {
      const user = users.get(id);
      return user ? { id: user.id, email: user.email, role: user.role } : null;
    },

    async createEvent(event) {
      const saved = copyEvent(event);
      events.set(saved.id, saved);
      return copyEvent(saved);
    },

    async saveEvent(event) {
      const saved = copyEvent(event);
      events.set(saved.id, saved);
      return copyEvent(saved);
    },

    async getEvent(id) {
      return copyEvent(events.get(id) ?? null);
    },

    async listEvents() {
      return Array.from(events.values(), copyEvent);
    },

    async saveTier(tier) {
      const saved = copyRecord(tier);
      tiers.set(saved.id, saved);
      return copyRecord(saved);
    },

    async getTier(id) {
      return copyRecord(tiers.get(id) ?? null);
    },

    async reserveSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold + quantity > tier.capacity) return null;
      tier.sold += quantity;
      return copyRecord(tier);
    },

    async releaseSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold < quantity) return null;
      tier.sold -= quantity;
      return copyRecord(tier);
    },

    async listTiersByEvent(eventId) {
      return Array.from(tiers.values())
        .filter((tier) => tier.eventId === eventId)
        .map(copyRecord);
    },

    async saveBooking(booking) {
      const saved = copyRecord(booking);
      bookings.set(saved.id, saved);
      bookingIdsByReference.set(saved.reference, saved.id);
      return copyRecord(saved);
    },

    async getBookingByReference(reference) {
      const id = bookingIdsByReference.get(reference);
      return copyRecord(id === undefined ? null : bookings.get(id));
    },

    async compareAndSetBookingStatus(reference, expectedStatus, updates) {
      const id = bookingIdsByReference.get(reference);
      const booking = id === undefined ? null : bookings.get(id);
      if (!booking || booking.status !== expectedStatus) return false;
      Object.assign(booking, updates);
      return true;
    },

    async markBookingCheckedIn(reference, eventId, checkedInAt) {
      const id = bookingIdsByReference.get(reference);
      const booking = id === undefined ? null : bookings.get(id);
      if (!booking || booking.eventId !== eventId || booking.status !== 'paid') return false;
      booking.status = 'checked_in';
      booking.checkedInAt = checkedInAt;
      return true;
    },

    async listPendingBookings() {
      return Array.from(bookings.values())
        .filter((booking) => booking.status === 'pending')
        .map(copyRecord);
    },

    async listBookingsByUser(userId) {
      return Array.from(bookings.values())
        .filter((booking) => booking.userId === userId)
        .map(copyRecord);
    },

    async createWaitlistEntry(entry) {
      const duplicate = Array.from(waitlistEntries.values()).some((saved) =>
        saved.tierId === entry.tierId
        && saved.userId === entry.userId
        && (saved.status === 'waiting' || saved.status === 'offered'));
      if (duplicate) return null;
      const saved = { ...entry, status: 'waiting' };
      waitlistEntries.set(saved.id, saved);
      return copyRecord(saved);
    },

    async getWaitlistEntry(id) {
      return copyRecord(waitlistEntries.get(id) ?? null);
    },

    async listWaitlistEntriesByTier(tierId) {
      return Array.from(waitlistEntries.values())
        .filter((entry) => entry.tierId === tierId && entry.status === 'waiting')
        .sort((first, second) => first.createdAt.localeCompare(second.createdAt))
        .map(copyRecord);
    },

    async getActiveWaitlistOfferByTier(tierId) {
      const entry = Array.from(waitlistEntries.values()).find(
        (saved) => saved.tierId === tierId && saved.status === 'offered',
      );
      return copyRecord(entry ?? null);
    },

    async reserveWaitlistOffer(entryId, offerExpiresAt) {
      const entry = waitlistEntries.get(entryId);
      if (!entry || entry.status !== 'waiting') return null;
      if (Array.from(waitlistEntries.values()).some(
        (saved) => saved.tierId === entry.tierId && saved.status === 'offered',
      )) return null;
      const tier = tiers.get(entry.tierId);
      if (!tier || tier.sold + entry.quantity > tier.capacity) return null;
      tier.sold += entry.quantity;
      entry.status = 'offered';
      entry.offerExpiresAt = offerExpiresAt;
      return copyRecord(entry);
    },

    async expireWaitlistOffer(entryId, now) {
      const entry = waitlistEntries.get(entryId);
      if (
        !entry
        || entry.status !== 'offered'
        || entry.offerExpiresAt > now
      ) return null;
      const tier = tiers.get(entry.tierId);
      if (!tier || tier.sold < entry.quantity) return null;
      tier.sold -= entry.quantity;
      entry.status = 'expired';
      entry.offerExpiresAt = null;
      return copyRecord(entry);
    },

    async acceptWaitlistOffer(entryId, userId, booking, now) {
      const entry = waitlistEntries.get(entryId);
      if (!entry || entry.userId !== userId) return { status: 'not-found' };
      if (entry.status !== 'offered') return { status: 'inactive', entry: copyRecord(entry) };
      if (entry.offerExpiresAt <= now) return { status: 'expired', entry: copyRecord(entry) };
      entry.status = 'accepted';
      entry.offerExpiresAt = null;
      const saved = copyRecord(booking);
      bookings.set(saved.id, saved);
      bookingIdsByReference.set(saved.reference, saved.id);
      return { status: 'accepted', booking: copyRecord(saved) };
    },

    async listExpiredWaitlistOffers(now) {
      return Array.from(waitlistEntries.values())
        .filter((entry) =>
          entry.status === 'offered' && entry.offerExpiresAt <= now)
        .map(copyRecord);
    },

    async listWaitlistOffersByUser(userId) {
      return Array.from(waitlistEntries.values())
        .filter((entry) => entry.userId === userId && entry.status === 'offered')
        .map((entry) => {
          const tier = tiers.get(entry.tierId);
          const event = tier ? events.get(tier.eventId) : null;
          return {
            ...copyRecord(entry),
            tierName: tier?.name ?? null,
            priceCents: tier?.priceCents ?? null,
            event: event ? {
              id: event.id,
              title: event.title,
              startsAt: event.startsAt,
              city: event.city,
            } : null,
          };
        });
    },
  };
}
