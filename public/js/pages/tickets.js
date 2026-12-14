import { cancelBooking, listMyBookings, pay } from '../api.js';
import { el, formatDate, formatMoney } from '../ui.js';
import { getSession, renderSessionNav } from '../session.js';

const message = document.querySelector('#tickets-message');
const ticketList = document.querySelector('#ticket-list');

function ticketCard(booking) {
  const eventTitle = booking.event?.title ?? 'Event details unavailable';
  const details = [
    el('p', { className: 'event-venue' }, `${booking.event?.city ?? ''} · ${booking.tierName ?? 'Ticket tier'}`),
    el('p', { className: 'event-date' }, booking.event?.startsAt ? formatDate(booking.event.startsAt) : ''),
    el('p', {}, `${booking.quantity} ${booking.quantity === 1 ? 'ticket' : 'tickets'} · ${formatMoney(booking.amountCents)}`),
    el('p', { className: 'booking-reference' }, `Reference: ${booking.reference}`),
    el('p', { className: 'booking-status' }, `Status: ${booking.status}`),
  ];
  const card = el('article', { className: 'ticket-card' }, [
    el('h2', {}, eventTitle),
    ...details,
  ]);

  if (booking.status === 'pending') {
    const actions = el('div', { className: 'ticket-actions' });
    const payButton = el('button', {
      className: 'button button-primary',
      type: 'button',
      onclick: async () => {
        await updateBooking(payButton, () => pay(booking.reference), 'Payment failed.');
      },
    }, 'Pay now');
    const cancelButton = el('button', {
      className: 'button button-outline',
      type: 'button',
      onclick: async () => {
        await updateBooking(cancelButton, () => cancelBooking(booking.reference), 'Cancellation failed.');
      },
    }, 'Cancel booking');
    actions.append(payButton, cancelButton);
    card.append(actions);
  }
  return card;
}

async function updateBooking(button, action, fallback) {
  button.disabled = true;
  message.textContent = 'Updating your booking…';
  try {
    await action();
    await loadTickets();
  } catch (error) {
    message.textContent = error.message || fallback;
    button.disabled = false;
  }
}

async function loadTickets() {
  message.textContent = 'Loading your tickets…';
  ticketList.replaceChildren();
  try {
    const bookings = await listMyBookings();
    message.textContent = bookings.length
      ? `${bookings.length} ${bookings.length === 1 ? 'booking' : 'bookings'}`
      : 'You do not have any bookings yet.';
    ticketList.replaceChildren(...bookings.map(ticketCard));
  } catch (error) {
    message.textContent = error.message || 'Your tickets could not be loaded.';
    if (error.code === 'UNAUTHENTICATED') {
      ticketList.append(el('a', { className: 'text-link', href: '/login.html' }, 'Sign in to view your tickets'));
    }
  }
}

renderSessionNav();
const session = getSession();
if (!session) {
  message.textContent = 'Sign in to view your tickets.';
  ticketList.append(el('a', { className: 'text-link', href: '/login.html' }, 'Sign in'));
} else if (session.user.role !== 'attendee') {
  message.textContent = 'My tickets are available to attendee accounts.';
} else {
  loadTickets();
}
