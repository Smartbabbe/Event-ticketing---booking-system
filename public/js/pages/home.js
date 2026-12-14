import { listEvents } from '../api.js';
import { el, formatDate, formatMoney } from '../ui.js';
import { renderSessionNav } from '../session.js';

const form = document.querySelector('#filters');
const eventList = document.querySelector('#event-list');
const message = document.querySelector('#home-message');
const resultCount = document.querySelector('#result-count');

function readFilters() {
  const maxPriceValue = form.elements.maxPrice.value;
  return {
    q: form.elements.q.value,
    city: form.elements.city.value,
    from: form.elements.from.value || undefined,
    to: form.elements.to.value || undefined,
    maxPriceCents: maxPriceValue === '' ? undefined : Number(maxPriceValue) * 100,
    onlyAvailable: form.elements.onlyAvailable.checked,
    sortBy: form.elements.sortBy.value,
  };
}

function eventCard(event) {
  const price = event.minPriceCents === null
    ? 'No ticket tiers'
    : `From ${formatMoney(event.minPriceCents)}`;
  const availability = event.seatsLeft > 0
    ? `${event.seatsLeft} seats left`
    : 'Sold out';
  return el('article', { className: 'event-card' }, [
    el('div', { className: 'card-topline' }, [
      el('span', { className: 'city-tag' }, event.city),
      el('span', { className: event.seatsLeft > 0 ? 'availability' : 'availability sold-out' }, availability),
    ]),
    el('h3', {}, event.title),
    el('p', { className: 'event-venue' }, event.venue),
    el('p', { className: 'event-date' }, formatDate(event.startsAt)),
    el('div', { className: 'card-bottom' }, [
      el('strong', { className: 'event-price' }, price),
      el('a', {
        className: 'button button-outline',
        href: `/event.html?id=${encodeURIComponent(event.id)}`,
      }, 'View event'),
    ]),
  ]);
}

async function showEvents() {
  message.textContent = 'Loading events…';
  resultCount.textContent = '';
  eventList.replaceChildren();
  try {
    const events = await listEvents(readFilters());
    message.textContent = '';
    resultCount.textContent = `${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    if (events.length === 0) {
      eventList.append(el('p', { className: 'empty-state' }, 'No events match those filters. Try changing your search.'));
      return;
    }
    eventList.replaceChildren(...events.map(eventCard));
  } catch (error) {
    resultCount.textContent = '';
    message.textContent = error.message || 'Events could not be loaded.';
  }
}

renderSessionNav();
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (form.reportValidity()) showEvents();
});
form.addEventListener('reset', () => {
  setTimeout(showEvents, 0);
});

showEvents();
