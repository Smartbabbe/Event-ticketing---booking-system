import { addTier, createEvent, publishEvent } from '../api.js';
import { el } from '../ui.js';
import { getSession, renderSessionNav } from '../session.js';

const eventForm = document.querySelector('#event-form');
const tierSection = document.querySelector('#tier-section');
const tierForm = document.querySelector('#tier-form');
const publishButton = document.querySelector('#publish-button');
const message = document.querySelector('#organizer-message');
const eventLink = document.querySelector('#event-link');
let currentEvent = null;
let tiersAdded = 0;

function setLoading(form, loading, text) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = loading;
  message.textContent = loading ? text : '';
}

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!eventForm.reportValidity()) return;
  setLoading(eventForm, true, 'Creating your event…');
  const form = new FormData(eventForm);
  try {
    const startsAt = new Date(form.get('startsAt')).toISOString();
    currentEvent = await createEvent({
      title: form.get('title'),
      city: form.get('city'),
      venue: form.get('venue'),
      startsAt,
    });
    eventForm.hidden = true;
    tierSection.hidden = false;
    message.textContent = `Draft created: ${currentEvent.title}`;
  } catch (error) {
    message.textContent = error.message || 'The event could not be created.';
    eventForm.querySelector('button[type="submit"]').disabled = false;
  }
});

tierForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!tierForm.reportValidity() || !currentEvent) return;
  setLoading(tierForm, true, 'Adding ticket tier…');
  const form = new FormData(tierForm);
  try {
    await addTier(currentEvent.id, {
      name: form.get('name'),
      priceCents: Number(form.get('priceCents')),
      capacity: Number(form.get('capacity')),
    });
    tiersAdded += 1;
    tierForm.querySelector('button[type="submit"]').disabled = false;
    publishButton.disabled = false;
    tierForm.reset();
    message.textContent = 'Ticket tier added.';
  } catch (error) {
    message.textContent = error.message || 'The ticket tier could not be added.';
    tierForm.querySelector('button[type="submit"]').disabled = false;
  }
});

publishButton.addEventListener('click', async () => {
  if (!currentEvent || tiersAdded === 0) return;
  publishButton.disabled = true;
  message.textContent = 'Publishing your event…';
  try {
    const published = await publishEvent(currentEvent.id);
    message.textContent = 'Your event is now published.';
    eventLink.replaceChildren(
      el('a', {
        className: 'text-link',
        href: `/event.html?id=${encodeURIComponent(published.id)}`,
      }, 'View published event'),
    );
    tierForm.hidden = true;
  } catch (error) {
    message.textContent = error.message || 'The event could not be published.';
    publishButton.disabled = false;
  }
});

renderSessionNav();
const session = getSession();
if (!session) {
  eventForm.hidden = true;
  message.textContent = 'Sign in with an organizer account to create events.';
  message.append(' ', el('a', { className: 'text-link', href: '/login.html' }, 'Sign in'));
} else if (session.user.role !== 'organizer') {
  eventForm.hidden = true;
  message.textContent = 'Only organizer accounts can create events.';
}
