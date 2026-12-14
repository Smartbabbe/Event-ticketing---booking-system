import { createRouter } from './router.js';
import { createMemoryRepository } from '../repositories/memory.js';
import { createBookingService } from '../services/bookingService.js';
import { createEventService } from '../services/eventService.js';
import { mockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { createAuthService } from '../services/authService.js';
import { requireRole } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';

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
  tokenSecret = process.env.TOKEN_SECRET,
} = {}) {
  const router = createRouter();
  const events = createEventService(repository);
  const bookings = createBookingService(repository, paymentGateway);
  const auth = createAuthService(repository, tokenSecret);

  registerAuthRoutes(router, { authService: auth, tokenSecret });

  router.add('POST', '/api/events', ({ headers, body }) =>
    events.createEvent(body, requireRole(headers, 'organizer', tokenSecret).id));
  router.add('POST', '/api/events/:id/tiers', ({ headers, params, body }) => {
    const organizer = requireRole(headers, 'organizer', tokenSecret);
    return events.addTier(params.id, body, organizer.id);
  });
  router.add('POST', '/api/events/:id/publish', ({ headers, params }) => {
    const organizer = requireRole(headers, 'organizer', tokenSecret);
    return events.publishEvent(params.id, organizer.id);
  });
  router.add('GET', '/api/events', ({ query }) => {
    const { criteria, sortBy } = parseSearchQuery(query);
    return events.search(criteria, sortBy);
  });
  router.add('GET', '/api/events/:id', ({ params }) => events.getPublishedEvent(params.id));
  router.add('GET', '/api/bookings', ({ headers }) => {
    const attendee = requireRole(headers, 'attendee', tokenSecret);
    return bookings.listMyBookings(attendee.id);
  });
  router.add('GET', '/api/bookings/:reference', ({ headers, params }) => {
    const attendee = requireRole(headers, 'attendee', tokenSecret);
    return bookings.getBooking(params.reference, attendee.id);
  });
  router.add('POST', '/api/bookings', ({ headers, body }) =>
    bookings.createBooking(body, requireRole(headers, 'attendee', tokenSecret).id));
  router.add('POST', '/api/bookings/:reference/pay', ({ headers, params, body }) =>
    bookings.payBooking(params.reference, requireRole(headers, 'attendee', tokenSecret).id, body ?? {}));
  router.add('POST', '/api/bookings/:reference/cancel', ({ headers, params }) => {
    const attendee = requireRole(headers, 'attendee', tokenSecret);
    return bookings.cancelBooking(params.reference, attendee.id);
  });

  return router;
}
