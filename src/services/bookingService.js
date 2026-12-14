import {
  bookTickets as bookDomainTickets,
  createStore,
} from '../domain/inventory.js';
import { assertTransition, BOOKING_STATES } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

function requireUserId(userId) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new DomainError('VALIDATION', 'userId must be a non-empty string');
  }
  return userId.trim();
}

function requireRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('VALIDATION', `${field} must be an object`);
  }
}

export function createBookingService(repository, paymentGateway) {
  async function bookingDetails(booking) {
    const [event, tier] = await Promise.all([
      repository.getEvent(booking.eventId),
      repository.getTier(booking.tierId),
    ]);
    return {
      ...booking,
      event: event ? {
        id: event.id,
        title: event.title,
        city: event.city,
        startsAt: event.startsAt,
      } : null,
      tierName: tier?.name ?? null,
    };
  }

  return {
    async createBooking(input, userId) {
      requireRecord(input, 'booking');
      const callerId = requireUserId(userId);
      const tier = await repository.getTier(input.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier not found: ${input.tierId}`);
      const event = await repository.getEvent(tier.eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event not found: ${tier.eventId}`);
      if (event.status !== 'PUBLISHED') {
        throw new DomainError('INVALID_STATE', 'Cannot book tickets for an unpublished event');
      }

      const store = createStore();
      store.tiers.set(tier.id, { ...tier });
      const domainBooking = bookDomainTickets(store, {
        tierId: tier.id,
        attendee: callerId,
        quantity: input.quantity,
      });
      const { totalCents, ...booking } = domainBooking;
      await repository.saveTier(store.tiers.get(tier.id));
      return repository.saveBooking({
        ...booking,
        userId: callerId,
        amountCents: totalCents,
        status: BOOKING_STATES.PENDING,
      });
    },

    async payBooking(reference, userId, options = {}) {
      const callerId = requireUserId(userId);
      requireRecord(options, 'payment');
      if (options.decline !== undefined && typeof options.decline !== 'boolean') {
        throw new DomainError('VALIDATION', 'decline must be true or false');
      }

      const booking = await repository.getBookingByReference(reference.trim().toUpperCase());
      if (!booking) throw new DomainError('NOT_FOUND', `No booking with reference ${reference}`);
      if (booking.userId !== callerId) {
        throw new DomainError('FORBIDDEN', 'Only the attendee who made this booking can pay for it');
      }
      assertTransition(booking.status, BOOKING_STATES.PAID);

      const result = await paymentGateway.charge({ decline: options.decline ?? false });
      if (result.status === 'declined') {
        throw new DomainError('PAYMENT_DECLINED', 'The mock payment was declined');
      }
      if (result.status !== 'success') {
        throw new Error('Payment gateway returned an unknown result');
      }

      booking.status = BOOKING_STATES.PAID;
      booking.paidAt = new Date().toISOString();
      return repository.saveBooking(booking);
    },

    async getBooking(reference, userId) {
      const callerId = requireUserId(userId);
      const booking = await repository.getBookingByReference(reference.trim().toUpperCase());
      if (!booking) throw new DomainError('NOT_FOUND', `No booking with reference ${reference}`);
      if (booking.userId !== callerId) {
        throw new DomainError('FORBIDDEN', 'Only the attendee who made this booking can read it');
      }
      return bookingDetails(booking);
    },

    async listMyBookings(userId) {
      const callerId = requireUserId(userId);
      const bookings = await repository.listBookingsByUser(callerId);
      return Promise.all(bookings.map(bookingDetails));
    },

    async cancelBooking(reference, userId) {
      const callerId = requireUserId(userId);
      const booking = await repository.getBookingByReference(reference.trim().toUpperCase());
      if (!booking) throw new DomainError('NOT_FOUND', `No booking with reference ${reference}`);
      if (booking.userId !== callerId) {
        throw new DomainError('FORBIDDEN', 'Only the attendee who made this booking can cancel it');
      }
      if (booking.status !== BOOKING_STATES.PENDING) {
        throw new DomainError('INVALID_TRANSITION', 'Only unpaid bookings can be cancelled');
      }
      assertTransition(booking.status, BOOKING_STATES.CANCELLED);

      const tier = await repository.getTier(booking.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier not found: ${booking.tierId}`);
      tier.sold -= booking.quantity;
      booking.status = BOOKING_STATES.CANCELLED;
      booking.cancelledAt = new Date().toISOString();
      await repository.saveTier(tier);
      return repository.saveBooking(booking);
    },
  };
}
