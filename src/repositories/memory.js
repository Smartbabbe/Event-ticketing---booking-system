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

  return {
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
  };
}
