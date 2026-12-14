import { getToken, setSession } from './session.js';

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function request(path, { method = 'GET', body, authenticated = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = authenticated ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new ApiError('INVALID_RESPONSE', 'The server returned an invalid response.');
  }
  if (!response.ok) {
    throw new ApiError(
      result?.error?.code ?? 'INTERNAL_ERROR',
      result?.error?.message ?? 'The request could not be completed.',
    );
  }
  return result;
}

export async function signup(input) {
  const result = await request('/api/auth/signup', {
    method: 'POST',
    body: input,
    authenticated: false,
  });
  setSession(result);
  return result;
}

export async function login(input) {
  const result = await request('/api/auth/login', {
    method: 'POST',
    body: input,
    authenticated: false,
  });
  setSession(result);
  return result;
}

export function getCurrentUser() {
  return request('/api/auth/me');
}

export function listEvents(criteria = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(criteria)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const suffix = query.size > 0 ? `?${query}` : '';
  return request(`/api/events${suffix}`, { authenticated: false });
}

export function getEvent(id) {
  return request(`/api/events/${encodeURIComponent(id)}`, { authenticated: false });
}

export function createBooking(input) {
  return request('/api/bookings', { method: 'POST', body: input });
}

export function pay(reference, input = {}) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: input,
  });
}

export function listMyBookings() {
  return request('/api/bookings');
}

export function getMyBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}`);
}

export function getTicketToken(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/ticket-token`);
}

export function checkInTicket(code, eventId) {
  return request('/api/checkin', {
    method: 'POST',
    body: { code, eventId },
  });
}

export function cancelBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST',
  });
}

export function getRefundPreview(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/refund-preview`);
}

export function joinWaitlist(tierId, quantity = 1) {
  return request('/api/waitlist', {
    method: 'POST',
    body: { tierId, quantity },
  });
}

export function listMyWaitlistOffers() {
  return request('/api/waitlist/offers');
}

export function acceptWaitlistOffer(id) {
  return request(`/api/waitlist/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
  });
}

export function createEvent(input) {
  return request('/api/events', { method: 'POST', body: input });
}

export function addTier(eventId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, {
    method: 'POST',
    body: input,
  });
}

export function publishEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}/publish`, {
    method: 'POST',
  });
}
