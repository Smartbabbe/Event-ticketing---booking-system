// A tiny router: it remembers which function handles which method + path.
// It knows nothing about tickets or bookings.

import { DomainError } from '../domain/errors.js';

// "/api/events/42" becomes ['api', 'events', '42'].
function splitPath(path) {
  return path.split('/').filter(Boolean); // filter(Boolean) drops empty pieces
}

export function createRouter() {
  const routes = [];

  // Register a route, e.g. add('GET', '/api/events/:id', handler)
  function add(method, path, handler) {
    routes.push({ method: method.toUpperCase(), parts: splitPath(path), handler });
  }

  // Find the route for a request.
  // Returns { handler, params } or null when nothing matches.
  function match(method, path) {
    const wanted = splitPath(path);

    for (const route of routes) {
      if (route.method !== method.toUpperCase()) continue;
      if (route.parts.length !== wanted.length) continue;

      // A part starting with ":" (like ":id") matches anything.
      // Every other part must be exactly the same.
      const fits = route.parts.every((part, i) => part.startsWith(':') || part === wanted[i]);
      if (!fits) continue;

      // Collect the values that landed in the ":" positions.
      const params = {};
      route.parts.forEach((part, i) => {
        if (part.startsWith(':')) params[part.slice(1)] = decode(wanted[i]);
      });
      return { handler: route.handler, params };
    }
    return null;
  }

  return { add, match };
}

// URLs write special characters as codes (a space is %20). This turns them back.
// A broken code such as "%zz" is the client's mistake, so it becomes a 400.
function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    throw new DomainError('VALIDATION', 'The URL is not correctly encoded');
  }
}