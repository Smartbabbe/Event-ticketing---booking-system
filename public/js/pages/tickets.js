import {
  acceptWaitlistOffer,
  cancelBooking,
  getRefundPreview,
  getTicketToken,
  listMyBookings,
  listMyWaitlistOffers,
  pay,
} from '../api.js';
import { el, formatDate, formatMoney } from '../ui.js';
import { getSession, renderSessionNav } from '../session.js';
import { drawQr } from '../qr.js';

const message = document.querySelector('#tickets-message');
const ticketList = document.querySelector('#ticket-list');
const offerMessage = document.querySelector('#offers-message');
const offerList = document.querySelector('#offer-list');
let countdownTimers = [];

async function ticketCard(booking) {
  const eventTitle = booking.event?.title ?? 'Event details unavailable';
  const details = [
    el('p', { className: 'event-venue' }, `${booking.event?.city ?? ''} · ${booking.tierName ?? 'Ticket tier'}`),
    el('p', { className: 'event-date' }, booking.event?.startsAt ? formatDate(booking.event.startsAt) : ''),
    el('p', {}, `${booking.quantity} ${booking.quantity === 1 ? 'ticket' : 'tickets'} · ${formatMoney(booking.amountCents)}`),
    el('p', { className: 'booking-reference' }, `Reference: ${booking.reference}`),
    el('p', { className: 'booking-status' }, `Status: ${booking.status}`),
  ];
  if (booking.paidAt && booking.cancelReason === 'user') {
    details.push(el(
      'p',
      { className: 'refund-amount' },
      `Refund amount: ${formatMoney(booking.refundCents ?? 0)}`,
    ));
  }
  const card = el('article', { className: 'ticket-card' }, [
    el('h2', {}, eventTitle),
    ...details,
  ]);
  if (booking.status === 'paid') {
    const qrRegion = el('section', {
      className: 'ticket-qr',
      'aria-label': 'Ticket QR code',
    });
    const qrMessage = el('p', { className: 'message', role: 'status', 'aria-live': 'polite' }, 'Loading ticket code…');
    qrRegion.append(qrMessage);
    card.append(qrRegion);
    try {
      const { token } = await getTicketToken(booking.reference);
      drawQr(qrRegion, token);
      qrMessage.textContent = 'Show this QR code to staff at the event.';
      qrRegion.append(qrMessage);
    } catch (error) {
      qrMessage.textContent = error.message || 'The ticket QR code could not be loaded.';
    }
  }
  const canCancel = booking.status === 'pending' || booking.status === 'paid';
  if (canCancel) {
    const actions = el('div', { className: 'ticket-actions' });
    if (booking.status === 'pending') {
      const payButton = el('button', {
        className: 'button button-primary',
        type: 'button',
        onclick: async () => {
          await updateBooking(payButton, () => pay(booking.reference), 'Payment failed.');
        },
      }, 'Pay now');
      actions.append(payButton);
    }

    const confirmation = el('section', {
      className: 'cancellation-panel',
      hidden: true,
      'aria-label': 'Confirm booking cancellation',
    });
    const refundText = el('p', { role: 'status', 'aria-live': 'polite' });
    const confirmButton = el('button', {
      className: 'button button-primary',
      type: 'button',
      disabled: true,
      onclick: async () => {
        await updateBooking(confirmButton, () => cancelBooking(booking.reference), 'Cancellation failed.');
      },
    }, 'Confirm cancellation');
    const keepButton = el('button', {
      className: 'button button-outline',
      type: 'button',
      onclick: () => {
        confirmation.hidden = true;
        cancelButton.disabled = false;
      },
    }, 'Keep booking');
    confirmation.append(refundText, confirmButton, keepButton);

    const cancelButton = el('button', {
      className: 'button button-outline',
      type: 'button',
      onclick: async () => {
        cancelButton.disabled = true;
        confirmation.hidden = false;
        confirmButton.disabled = true;
        refundText.textContent = 'Checking the refund amount…';
        try {
          const preview = await getRefundPreview(booking.reference);
          refundText.textContent = `Refund amount: ${formatMoney(preview.refundCents)}.`;
          confirmButton.disabled = false;
        } catch (error) {
          refundText.textContent = error.message || 'The cancellation amount could not be calculated.';
          cancelButton.disabled = false;
        }
      },
    }, 'Cancel booking');
    actions.append(cancelButton);
    card.append(actions, confirmation);
  }
  return card;
}

async function updateBooking(button, action, fallback) {
  button.disabled = true;
  message.textContent = 'Updating your booking…';
  try {
    await action();
    await Promise.all([loadTickets(), loadOffers()]);
  } catch (error) {
    message.textContent = error.message || fallback;
    button.disabled = false;
  }
}

function offerCard(offer) {
  const countdown = el('p', { className: 'offer-countdown', role: 'timer' });
  const expiry = Date.parse(offer.offerExpiresAt);
  let interval;
  const updateCountdown = () => {
    const secondsLeft = Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
    if (secondsLeft === 0) {
      countdown.textContent = 'Offer expired; checking for the next offer…';
      clearInterval(interval);
      setTimeout(loadOffers, 500);
      return;
    }
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, '0');
    countdown.textContent = `Offer expires in ${minutes}:${seconds}`;
  };
  updateCountdown();
  if (expiry > Date.now()) {
    interval = setInterval(updateCountdown, 1000);
    countdownTimers.push(interval);
  }

  const acceptButton = el('button', {
    className: 'button button-primary',
    type: 'button',
    onclick: async () => {
      await updateBooking(acceptButton, () => acceptWaitlistOffer(offer.id), 'The offer could not be accepted.');
    },
  }, 'Accept offer');

  return el('article', { className: 'ticket-card waitlist-offer' }, [
    el('h3', {}, offer.event?.title ?? 'Event offer'),
    el('p', { className: 'event-venue' }, `${offer.event?.city ?? ''} · ${offer.tierName ?? 'Ticket tier'}`),
    el('p', {}, `${offer.quantity} ${offer.quantity === 1 ? 'ticket' : 'tickets'} · ${formatMoney(offer.priceCents * offer.quantity)}`),
    countdown,
    acceptButton,
  ]);
}

async function loadOffers() {
  countdownTimers.forEach(clearInterval);
  countdownTimers = [];
  offerMessage.textContent = 'Checking for waitlist offers…';
  offerList.replaceChildren();
  try {
    const offers = await listMyWaitlistOffers();
    offerMessage.textContent = offers.length
      ? `${offers.length} active ${offers.length === 1 ? 'offer' : 'offers'}`
      : 'You do not have any active waitlist offers.';
    offerList.replaceChildren(...offers.map(offerCard));
  } catch (error) {
    offerMessage.textContent = error.message || 'Waitlist offers could not be loaded.';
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
    ticketList.replaceChildren(...await Promise.all(bookings.map(ticketCard)));
  } catch (error) {
    message.textContent = error.message || 'Your tickets could not be loaded.';
    if (error.code === 'UNAUTHENTICATED') {
      ticketList.append(el(
        'a',
        { className: 'text-link', href: '/login.html' },
        'Register or sign in to view your tickets',
      ));
    }
  }
}

renderSessionNav();
const session = getSession();
if (!session) {
  message.textContent = 'Register or sign in to view your tickets.';
  offerMessage.textContent = 'Register or sign in to view waitlist offers.';
  ticketList.append(el(
    'a',
    { className: 'text-link', href: '/login.html' },
    'Register or sign in',
  ));
} else if (session.user.role !== 'attendee') {
  message.textContent = 'My tickets are available to attendee accounts.';
  offerMessage.textContent = 'Waitlist offers are available to attendee accounts.';
} else {
  loadTickets();
  loadOffers();
}
