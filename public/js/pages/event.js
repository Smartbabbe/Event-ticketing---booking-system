import { createBooking, getEvent, joinWaitlist, pay } from '../api.js';
import { el, formatDate, formatMoney } from '../ui.js';
import { getSession, renderSessionNav } from '../session.js';

const content = document.querySelector('#event-content');
const eventId = new URLSearchParams(window.location.search).get('id');

function homeLink(text = 'Browse all events') {
  return el('a', { className: 'text-link', href: '/' }, text);
}

function showError(message) {
  content.replaceChildren(
    el('section', { className: 'not-found' }, [
      el('p', { className: 'eyebrow' }, 'A little detour'),
      el('h1', {}, message),
      homeLink(),
    ]),
  );
}

function makeTierCard(event, tier) {
  const seatsLeft = Math.max(0, tier.capacity - tier.sold);
  const soldOut = seatsLeft === 0;
  const quantityId = `quantity-${tier.id}`;
  const status = soldOut ? 'Sold out' : `${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`;
  const maxQuantity = Math.min(10, seatsLeft);
  const quantity = el('input', {
    id: quantityId,
    name: 'quantity',
    type: 'number',
    min: '1',
    max: String(maxQuantity),
    step: '1',
    value: '1',
    required: true,
    disabled: soldOut,
  });
  const error = el('p', { className: 'form-error', role: 'alert', 'aria-live': 'polite' });
  const button = el('button', {
    className: 'button button-primary',
    type: 'submit',
    disabled: soldOut,
  }, soldOut ? 'Sold out' : 'Choose tickets');
  const waitlistButton = soldOut ? el('button', {
    className: 'button button-outline',
    type: 'button',
    onclick: async () => {
      error.className = 'form-error';
      error.textContent = '';
      const session = getSession();
      if (!session) {
        error.replaceChildren(
          'Create an attendee account or sign in to join the waitlist. ',
          el('a', {
            className: 'text-link',
            href: `/login.html?returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`,
          }, 'Register or sign in'),
        );
        return;
      }
      if (session.user.role !== 'attendee') {
        error.textContent = 'Only attendee accounts can join the waitlist.';
        return;
      }
      waitlistButton.disabled = true;
      try {
        await joinWaitlist(tier.id, 1);
        error.className = 'form-success';
        error.textContent = 'You joined the waitlist for one ticket.';
      } catch (reason) {
        error.textContent = reason.message || 'You could not join the waitlist.';
        waitlistButton.disabled = false;
      }
    },
  }, 'Join waitlist') : null;
  const form = el('form', {
    className: 'tier-booking-form',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      error.textContent = '';
      if (!form.reportValidity()) return;

      const requestedQuantity = Number(quantity.value);
      if (requestedQuantity > 10 || requestedQuantity > seatsLeft) {
        error.textContent = `Choose no more than ${Math.min(10, seatsLeft)} tickets.`;
        return;
      }
      const session = getSession();
      if (!session) {
        error.replaceChildren(
          'Create an attendee account or sign in to book tickets. ',
          el('a', {
            className: 'text-link',
            href: `/login.html?returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`,
          }, 'Register or sign in'),
        );
        return;
      }
      if (session.user.role !== 'attendee') {
        error.textContent = 'Only attendee accounts can book tickets.';
        return;
      }

      button.disabled = true;
      try {
        const booking = await createBooking({ tierId: tier.id, quantity: requestedQuantity });
        showCheckout(event, tier, booking);
      } catch (reason) {
        error.textContent = reason.message || 'Tickets could not be booked. Please try again.';
        button.disabled = soldOut;
      }
    },
  }, [
    el('div', { className: 'quantity-field' }, [
      el('label', { htmlFor: quantityId }, 'Quantity'),
      quantity,
    ]),
    button,
    waitlistButton,
    error,
  ]);

  return el('article', { className: `tier-card${soldOut ? ' tier-card-sold-out' : ''}` }, [
    el('div', { className: 'tier-info' }, [
      el('div', {}, [
        el('h3', {}, tier.name),
        el('p', { className: soldOut ? 'availability sold-out' : 'availability' }, status),
      ]),
      el('strong', { className: 'tier-price' }, formatMoney(tier.priceCents)),
    ]),
    form,
  ]);
}

function renderEvent(event) {
  const heading = el('section', { className: 'event-hero' }, [
    homeLink(),
    el('p', { className: 'eyebrow' }, `${event.city} · ${formatDate(event.startsAt)}`),
    el('h1', {}, event.title),
    el('p', { className: 'event-location' }, event.venue),
  ]);
  const tiers = el('section', { className: 'ticket-section', 'aria-labelledby': 'ticket-title' }, [
    el('div', { className: 'section-heading' }, [
      el('div', {}, [
        el('p', { className: 'eyebrow' }, 'Make it yours'),
        el('h2', { id: 'ticket-title' }, 'Choose your tickets'),
      ]),
    ]),
    el('div', { className: 'tier-list' }, event.tiers.map((tier) => makeTierCard(event, tier))),
  ]);
  content.replaceChildren(heading, tiers);
}

function showCheckout(event, tier, booking) {
  const paymentError = el('p', {
    className: 'form-error',
    role: 'alert',
    'aria-live': 'assertive',
  });
  const declineId = 'simulate-decline';
  const simulateDecline = el('input', {
    id: declineId,
    name: 'decline',
    type: 'checkbox',
  });
  const payButton = el('button', {
    className: 'button button-primary',
    type: 'submit',
  }, 'Pay with mock card');
  const paymentForm = el('form', {
    className: 'payment-form',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      paymentError.textContent = '';

      payButton.disabled = true;
      try {
        const paidBooking = await pay(booking.reference, { decline: simulateDecline.checked });
        content.replaceChildren(
          el('section', { className: 'checkout-card success-card' }, [
            el('p', { className: 'eyebrow' }, 'You’re all set'),
            el('h1', {}, 'Your place is confirmed.'),
            el('p', {}, `You’re going to ${event.title}.`),
            el('p', { className: 'booking-reference' }, `Booking reference: ${paidBooking.reference}`),
            homeLink('Find another event'),
          ]),
        );
      } catch (reason) {
        paymentError.textContent = reason.message || 'Payment failed. Please try again.';
        payButton.disabled = false;
      }
    },
  }, [
    el('label', { className: 'mock-payment-toggle', htmlFor: declineId }, [
      simulateDecline,
      el('span', {}, 'Simulate a declined mock card (no card details needed)'),
    ]),
    paymentError,
    payButton,
  ]);

  const checkout = el('section', { className: 'checkout-card', 'aria-labelledby': 'checkout-title' }, [
    el('p', { className: 'eyebrow' }, 'Secure your spot'),
    el('h1', { id: 'checkout-title' }, 'Checkout'),
    el('p', { className: 'checkout-event' }, `${event.title} · ${tier.name}`),
    el('p', { className: 'checkout-total' }, [
      `${booking.quantity} ${booking.quantity === 1 ? 'ticket' : 'tickets'} · `,
      el('strong', {}, formatMoney(booking.amountCents)),
    ]),
    el('p', { className: 'message' }, 'Your booking is pending until you pay or cancel it.'),
    paymentForm,
    el('a', { className: 'text-link', href: '/tickets.html' }, 'View my tickets'),
    homeLink('Back to events'),
  ]);
  content.replaceChildren(checkout);
}

renderSessionNav();
if (!eventId) {
  showError('We couldn’t find that event.');
} else {
  getEvent(eventId)
    .then(renderEvent)
    .catch((error) => showError(error.message || 'This event is unavailable.'));
}
