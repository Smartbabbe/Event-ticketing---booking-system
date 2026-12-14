import {
  bookTickets as bookDomainTickets,
  createStore,
  joinWaitlist as joinDomainWaitlist,
  seatsLeft,
} from '../domain/inventory.js';
import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';
import { BOOKING_HOLD_MS, WAITLIST_OFFER_HOLD_MS } from '../lib/durations.js';

function requireRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('VALIDATION', `${field} must be an object`);
  }
}

function requireUserId(userId) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new DomainError('VALIDATION', 'userId must be a non-empty string');
  }
  return userId.trim();
}

function validDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new DomainError('VALIDATION', 'Invalid date');
  return date;
}

export function createWaitlistService(repository, { clock = systemClock } = {}) {
  async function offerAvailableSeats(tierId) {
    const activeOffer = await repository.getActiveWaitlistOfferByTier(tierId);
    if (activeOffer) {
      if (new Date(activeOffer.offerExpiresAt).getTime() <= clock.now().getTime()) {
        await expireOffer(activeOffer.id);
        return repository.getActiveWaitlistOfferByTier(tierId);
      }
      return activeOffer;
    }

    const [tier, waiting] = await Promise.all([
      repository.getTier(tierId),
      repository.listWaitlistEntriesByTier(tierId),
    ]);
    if (!tier || waiting.length === 0 || seatsLeft(tier) < waiting[0].quantity) return null;

    const expiresAt = new Date(clock.now().getTime() + WAITLIST_OFFER_HOLD_MS).toISOString();
    return repository.reserveWaitlistOffer(waiting[0].id, expiresAt);
  }

  async function expireOffer(entryId, now = clock.now()) {
    const currentTime = validDate(now);
    const expired = await repository.expireWaitlistOffer(entryId, currentTime.toISOString());
    if (!expired) return null;
    await offerAvailableSeats(expired.tierId);
    return expired;
  }

  return {
    async join(input, userId) {
      requireRecord(input, 'waitlist entry');
      const callerId = requireUserId(userId);
      const tier = await repository.getTier(input.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier not found: ${input.tierId}`);
      if (seatsLeft(tier) > 0) {
        throw new DomainError('NOT_SOLD_OUT', 'Join the waitlist only when the tier is sold out');
      }

      const event = await repository.getEvent(tier.eventId);
      if (!event || event.status !== 'PUBLISHED') {
        throw new DomainError('NOT_FOUND', `Event not found: ${tier.eventId}`);
      }

      const validationStore = createStore();
      validationStore.tiers.set(tier.id, { ...tier });
      const candidate = joinDomainWaitlist(validationStore, {
        tierId: tier.id,
        attendee: callerId,
        quantity: input.quantity,
      });
      const entry = await repository.createWaitlistEntry({
        id: candidate.id,
        tierId: tier.id,
        userId: callerId,
        quantity: candidate.quantity,
        createdAt: clock.now().toISOString(),
      });
      if (!entry) {
        throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on this tier waitlist');
      }
      const queue = await repository.listWaitlistEntriesByTier(tier.id);
      return { ...entry, position: queue.findIndex((queued) => queued.id === entry.id) + 1 };
    },

    async listMyOffers(userId) {
      const callerId = requireUserId(userId);
      const now = clock.now();
      const offers = await repository.listWaitlistOffersByUser(callerId);
      for (const offer of offers) {
        if (Date.parse(offer.offerExpiresAt) <= now.getTime()) {
          await expireOffer(offer.id, now);
        }
      }
      return repository.listWaitlistOffersByUser(callerId);
    },

    async acceptOffer(entryId, userId) {
      const callerId = requireUserId(userId);
      const entry = await repository.getWaitlistEntry(entryId);
      if (!entry || entry.userId !== callerId) {
        throw new DomainError('NOT_FOUND', `Waitlist offer not found: ${entryId}`);
      }
      if (entry.status !== 'offered') {
        if (entry.status === 'expired') {
          throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
        }
        throw new DomainError('INVALID_STATE', 'This waitlist entry has no active offer');
      }

      const now = validDate(clock.now());
      if (new Date(entry.offerExpiresAt).getTime() <= now.getTime()) {
        await expireOffer(entryId, now);
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }

      const tier = await repository.getTier(entry.tierId);
      const event = tier ? await repository.getEvent(tier.eventId) : null;
      if (!tier || !event || event.status !== 'PUBLISHED') {
        throw new DomainError('NOT_FOUND', 'The event for this waitlist offer is unavailable');
      }

      const acceptedAt = validDate(clock.now());
      if (new Date(entry.offerExpiresAt).getTime() <= acceptedAt.getTime()) {
        await expireOffer(entryId, acceptedAt);
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }

      const bookingStore = createStore();
      bookingStore.tiers.set(tier.id, {
        ...tier,
        capacity: entry.quantity,
        sold: 0,
      });
      const domainBooking = bookDomainTickets(bookingStore, {
        tierId: tier.id,
        attendee: callerId,
        quantity: entry.quantity,
      });
      const { totalCents, ...domainFields } = domainBooking;
      const booking = {
        ...domainFields,
        userId: callerId,
        amountCents: totalCents,
        status: 'pending',
        createdAt: acceptedAt.toISOString(),
        expiresAt: new Date(acceptedAt.getTime() + BOOKING_HOLD_MS).toISOString(),
      };
      const result = await repository.acceptWaitlistOffer(
        entryId,
        callerId,
        booking,
        acceptedAt.toISOString(),
      );
      if (result.status === 'accepted') {
        await offerAvailableSeats(entry.tierId);
        return result.booking;
      }
      if (result.status === 'expired') {
        await expireOffer(entryId, now);
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }
      if (result.status === 'not-found') {
        throw new DomainError('NOT_FOUND', `Waitlist offer not found: ${entryId}`);
      }
      throw new DomainError('INVALID_STATE', 'This waitlist offer is no longer available');
    },

    async offerAvailableSeats(tierId) {
      return offerAvailableSeats(tierId);
    },

    async expireOffer(entryId, now) {
      return expireOffer(entryId, now);
    },
  };
}
