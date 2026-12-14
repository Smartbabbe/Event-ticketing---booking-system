import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

function invalidTicket() {
  return new DomainError('INVALID', 'Ticket code is invalid');
}

export function createCheckinService(repository, {
  ticketTokenSecret,
  clock = systemClock,
} = {}) {
  return {
    async checkIn(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'check-in body must be an object');
      }
      const { code, eventId } = input;
      if (typeof code !== 'string' || code.trim() === '') {
        throw new DomainError('VALIDATION', 'code must be a non-empty ticket code');
      }
      if (typeof eventId !== 'string' || eventId.trim() === '') {
        throw new DomainError('VALIDATION', 'eventId must be a non-empty string');
      }

      let payload;
      try {
        payload = verifyTicketToken(code.trim(), ticketTokenSecret);
      } catch (error) {
        if (error instanceof DomainError) throw invalidTicket();
        throw error;
      }

      const checkedInAt = clock.now().toISOString();
      const admitted = await repository.markBookingCheckedIn(
        payload.reference,
        eventId.trim(),
        checkedInAt,
      );
      if (admitted) {
        return {
          reference: payload.reference,
          status: 'checked_in',
          checkedInAt,
        };
      }

      const current = await repository.getBookingByReference(payload.reference);
      if (current?.eventId === eventId.trim() && current.status === 'checked_in') {
        throw new DomainError(
          'DUPLICATE_SCAN',
          `Ticket was already used at ${current.checkedInAt ?? 'an unknown time'}`,
        );
      }
      throw invalidTicket();
    },
  };
}
