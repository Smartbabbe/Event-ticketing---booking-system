import { createRouter } from './router.js';
import { DomainError } from '../domain/errors.js';
import { createMemoryRepository } from '../repositories/memory.js';
import { createBookingService } from '../services/bookingService.js';
import { createEventService } from '../services/eventService.js';
import { mockPaymentGateway } from '../lib/mockPaymentGateway.js';

function requireUserId(headers) {
  const userId = headers['x-user-id'];
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new DomainError('UNAUTHORIZED', 'The x-user-id header is required');
  }
  return userId.trim();
}

function parseSearchQuery(query) {
  const maxPrice = query.get('maxPriceCents');
  const onlyAvailable = query.get('onlyAvailable');
  return {
    criteria: {
      q: query.get('q') ?? undefined,
      city: query.get('city') ?? undefined,
      from: query.get('from') ?? undefined,
      to: query.get('to') ?? undefined,
      maxPriceCents: maxPrice === null || maxPrice.trim() === '' ? undefined : Number(maxPrice),
      onlyAvailable: onlyAvailable === 'true'
        ? true
        : onlyAvailable === 'false'
          ? false
          : onlyAvailable ?? undefined,
    },
    sortBy: query.get('sortBy') ?? query.get('sort') ?? 'date',
  };
}

export function createApiRouter({
  repository = createMemoryRepository(),
  paymentGateway = mockPaymentGateway,
} = {}) {
  const router = createRouter();
  const events = createEventService(repository);
  const bookings = createBookingService(repository, paymentGateway);

  router.add('POST', '/api/events', ({ headers, body }) =>
    events.createEvent(body, requireUserId(headers)));
  router.add('POST', '/api/events/:id/tiers', ({ headers, params, body }) => {
    requireUserId(headers);
    return events.addTier(params.id, body);
  });
  router.add('POST', '/api/events/:id/publish', ({ headers, params }) => {
    requireUserId(headers);
    return events.publishEvent(params.id);
  });
  router.add('GET', '/api/events', ({ headers, query }) => {
    requireUserId(headers);
    const { criteria, sortBy } = parseSearchQuery(query);
    return events.search(criteria, sortBy);
  });
  router.add('POST', '/api/bookings', ({ headers, body }) =>
    bookings.createBooking(body, requireUserId(headers)));
  router.add('POST', '/api/bookings/:reference/pay', ({ headers, params, body }) =>
    bookings.payBooking(params.reference, requireUserId(headers), body ?? {}));
  router.add('POST', '/api/bookings/:reference/cancel', ({ headers, params }) => {
    requireUserId(headers);
    return bookings.cancelBooking(params.reference);
  });

  return router;
}
