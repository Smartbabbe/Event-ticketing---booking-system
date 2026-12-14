import {
  addTier as addDomainTier,
  createEvent as createDomainEvent,
  createStore,
  listEventSummaries,
  publishEvent as publishDomainEvent,
} from '../domain/inventory.js';
import { searchEvents } from '../domain/eventSearch.js';
import { DomainError } from '../domain/errors.js';

function requireRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('VALIDATION', `${field} must be an object`);
  }
}

function requireOwner(event, organizerId) {
  if (typeof organizerId !== 'string' || organizerId.trim() === '') {
    throw new DomainError('VALIDATION', 'organizerId must be a non-empty string');
  }
  if (event.organizerId !== organizerId.trim()) {
    throw new DomainError('FORBIDDEN', 'Only the event organizer can change this event');
  }
}

function buildDomainStore(event, tiers) {
  const store = createStore();
  const domainEvent = { ...event, tiers: tiers.map((tier) => ({ ...tier })) };
  store.events.set(domainEvent.id, domainEvent);
  for (const tier of domainEvent.tiers) store.tiers.set(tier.id, tier);
  return { store, event: domainEvent };
}

export function createEventService(repository) {
  return {
    async createEvent(input, organizerId) {
      requireRecord(input, 'event');
      if (typeof organizerId !== 'string' || organizerId.trim() === '') {
        throw new DomainError('VALIDATION', 'organizerId must be a non-empty string');
      }
      const store = createStore();
      const event = createDomainEvent(store, input);
      event.organizerId = organizerId;
      return repository.createEvent(event);
    },

    async addTier(eventId, input, organizerId) {
      requireRecord(input, 'tier');
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event not found: ${eventId}`);
      requireOwner(event, organizerId);
      const tiers = await repository.listTiersByEvent(eventId);
      const { store } = buildDomainStore(event, tiers);
      const tier = addDomainTier(store, eventId, input);
      return repository.saveTier(tier);
    },

    async publishEvent(eventId, organizerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event not found: ${eventId}`);
      requireOwner(event, organizerId);
      const tiers = await repository.listTiersByEvent(eventId);
      const { store } = buildDomainStore(event, tiers);
      const published = publishDomainEvent(store, eventId);
      return repository.saveEvent(published);
    },

    async getPublishedEvent(eventId) {
      const event = await repository.getEvent(eventId);
      if (!event || event.status !== 'PUBLISHED') {
        throw new DomainError('NOT_FOUND', `Event not found: ${eventId}`);
      }
      const tiers = await repository.listTiersByEvent(eventId);
      return { ...event, tiers };
    },

    async search(criteria = {}, sortBy = 'date') {
      const events = await repository.listEvents();
      const store = createStore();
      for (const event of events) {
        const tiers = await repository.listTiersByEvent(event.id);
        const withTiers = { ...event, tiers };
        store.events.set(withTiers.id, withTiers);
        for (const tier of tiers) store.tiers.set(tier.id, tier);
      }
      return searchEvents(listEventSummaries(store), criteria, sortBy);
    },
  };
}
