import {
  bookTickets as bookDomainTickets,
  createStore,
} from '../domain/inventory.js';
import { assertTransition, BOOKING_STATES } from '../domain/bookingStateMachine.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';
import { BOOKING_HOLD_MS } from '../lib/durations.js';
import { signTicketToken } from '../lib/ticketToken.js';
import { createSeatService } from './seatService.js';
import { createWaitlistService } from './waitlistService.js';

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

function asDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new DomainError('VALIDATION', 'Invalid date');
  return date;
}

export function createBookingService(
  repository,
  paymentGateway,
  {
    clock = systemClock,
    seatService,
    waitlistService,
    ticketTokenSecret = process.env.TICKET_TOKEN_SECRET,
  } = {},
) {
  const seats = seatService ?? createSeatService(repository);
  const waitlist = waitlistService ?? createWaitlistService(repository, { clock });

  async function releaseAndOffer(booking) {
    await seats.releaseSeats(booking.tierId, booking.quantity);
    await waitlist.offerAvailableSeats(booking.tierId);
  }

  async function expirePendingBooking(reference, now = clock.now()) {
    const currentTime = asDate(now);
    const booking = await repository.getBookingByReference(reference.trim().toUpperCase());
    if (!booking || booking.status !== BOOKING_STATES.PENDING) return null;
    const expiresAt = booking.expiresAt
      ? Date.parse(booking.expiresAt)
      : Date.parse(booking.createdAt) + BOOKING_HOLD_MS;
    if (expiresAt > currentTime.getTime()) return null;

    assertTransition(booking.status, BOOKING_STATES.CANCELLED);
    const changed = await repository.compareAndSetBookingStatus(
      booking.reference,
      BOOKING_STATES.PENDING,
      {
        status: BOOKING_STATES.CANCELLED,
        cancelledAt: currentTime.toISOString(),
        cancelReason: 'expired',
        refundCents: 0,
        expiresAt: booking.expiresAt,
      },
    );
    if (!changed) return null;

    const expiredBooking = {
      ...booking,
      status: BOOKING_STATES.CANCELLED,
      cancelledAt: currentTime.toISOString(),
      cancelReason: 'expired',
      refundCents: 0,
    };
    await releaseAndOffer(expiredBooking);
    return expiredBooking;
  }

  async function ownedBooking(reference, userId, action) {
    const callerId = requireUserId(userId);
    const booking = await repository.getBookingByReference(reference.trim().toUpperCase());
    if (!booking) throw new DomainError('NOT_FOUND', `No booking with reference ${reference}`);
    if (booking.userId !== callerId) {
      throw new DomainError('FORBIDDEN', `Only the attendee who made this booking can ${action} it`);
    }
    return booking;
  }

  async function refundAmountFor(booking) {
    if (booking.status === BOOKING_STATES.PENDING) return 0;
    if (booking.status !== BOOKING_STATES.PAID) {
      if (booking.cancelReason === 'expired') {
        throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
      }
      throw new DomainError('INVALID_TRANSITION', 'Only active bookings can be cancelled');
    }
    const event = await repository.getEvent(booking.eventId);
    if (!event) throw new DomainError('NOT_FOUND', `Event not found: ${booking.eventId}`);
    return calculateRefund({
      amountCents: booking.amountCents,
      startsAt: event.startsAt,
      now: clock.now(),
    });
  }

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
      const now = asDate(clock.now());
      await repository.saveTier(store.tiers.get(tier.id));
      return repository.saveBooking({
        ...booking,
        userId: callerId,
        amountCents: totalCents,
        status: BOOKING_STATES.PENDING,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + BOOKING_HOLD_MS).toISOString(),
        refundCents: 0,
      });
    },

    async payBooking(reference, userId, options = {}) {
      const callerId = requireUserId(userId);
      requireRecord(options, 'payment');
      if (options.decline !== undefined && typeof options.decline !== 'boolean') {
        throw new DomainError('VALIDATION', 'decline must be true or false');
      }

      let booking = await ownedBooking(reference, callerId, 'pay');
      if (booking.status === BOOKING_STATES.CANCELLED && booking.cancelReason === 'expired') {
        throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
      }
      if (booking.status === BOOKING_STATES.PENDING) {
        const expiresAt = booking.expiresAt
          ? Date.parse(booking.expiresAt)
          : Date.parse(booking.createdAt) + BOOKING_HOLD_MS;
        if (expiresAt <= asDate(clock.now()).getTime()) {
          await expirePendingBooking(booking.reference);
          throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
        }
      }
      assertTransition(booking.status, BOOKING_STATES.PAID);

      const result = await paymentGateway.charge({ decline: options.decline ?? false });
      if (result.status === 'declined') {
        throw new DomainError('PAYMENT_DECLINED', 'The mock payment was declined');
      }
      if (result.status !== 'success') {
        throw new Error('Payment gateway returned an unknown result');
      }

      const paidAt = asDate(clock.now()).toISOString();
      const changed = await repository.compareAndSetBookingStatus(
        booking.reference,
        BOOKING_STATES.PENDING,
        {
          status: BOOKING_STATES.PAID,
          paidAt,
          expiresAt: booking.expiresAt,
          refundCents: 0,
        },
      );
      if (!changed) {
        const reversal = await paymentGateway.refund({
          amountCents: booking.amountCents,
          reference: booking.reference,
        });
        if (reversal.status !== 'success') {
          throw new Error('Payment gateway could not reverse a payment for an inactive booking');
        }
        booking = await repository.getBookingByReference(booking.reference);
        if (booking?.cancelReason === 'expired') {
          throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
        }
        throw new DomainError('INVALID_TRANSITION', 'This booking is no longer pending');
      }
      return repository.getBookingByReference(booking.reference);
    },

    async getBooking(reference, userId) {
      const booking = await ownedBooking(reference, userId, 'read');
      return bookingDetails(booking);
    },

    async createTicketToken(reference, userId) {
      const booking = await ownedBooking(reference, userId, 'read');
      if (booking.status !== BOOKING_STATES.PAID) {
        throw new DomainError('INVALID_STATE', 'Only paid bookings have a valid ticket code');
      }
      return {
        token: signTicketToken(booking.reference, ticketTokenSecret, {
          now: asDate(clock.now()).getTime(),
        }),
      };
    },

    async listMyBookings(userId) {
      const callerId = requireUserId(userId);
      const bookings = await repository.listBookingsByUser(callerId);
      return Promise.all(bookings.map(bookingDetails));
    },

    async previewCancellation(reference, userId) {
      const booking = await ownedBooking(reference, userId, 'cancel');
      if (
        booking.paidAt
        && booking.cancelReason === 'user'
        && (booking.status === BOOKING_STATES.CANCELLED || booking.status === BOOKING_STATES.REFUNDED)
      ) {
        return { refundCents: booking.refundCents ?? 0 };
      }
      return { refundCents: await refundAmountFor(booking) };
    },

    async cancelBooking(reference, userId) {
      const booking = await ownedBooking(reference, userId, 'cancel');
      const now = asDate(clock.now());
      const refundCents = await refundAmountFor(booking);
      const nextStatus = booking.status === BOOKING_STATES.PENDING
        ? BOOKING_STATES.CANCELLED
        : refundCents > 0
          ? BOOKING_STATES.REFUNDED
          : BOOKING_STATES.CANCELLED;
      assertTransition(booking.status, nextStatus);

      const updates = {
        status: nextStatus,
        paidAt: booking.paidAt,
        cancelledAt: now.toISOString(),
        cancelReason: 'user',
        refundCents,
        refundedAt: booking.status === BOOKING_STATES.PAID && refundCents > 0
          ? now.toISOString()
          : null,
        expiresAt: booking.expiresAt,
      };
      const changed = await repository.compareAndSetBookingStatus(
        booking.reference,
        booking.status,
        updates,
      );
      if (!changed) {
        throw new DomainError('INVALID_TRANSITION', 'This booking has already changed state');
      }

      if (booking.status === BOOKING_STATES.PAID) {
        const result = await paymentGateway.refund({
          amountCents: refundCents,
          reference: booking.reference,
        });
        if (result.status !== 'success') {
          throw new Error('Payment gateway returned an unknown refund result');
        }
      }

      await releaseAndOffer(booking);
      return { ...booking, ...updates };
    },

    async expirePendingBooking(reference, now) {
      return expirePendingBooking(reference, now);
    },
  };
}
