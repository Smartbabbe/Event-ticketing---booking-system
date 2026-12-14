import { el } from './ui.js';

const SESSION_KEY = 'gather.session';

export function getSession() {
  const stored = sessionStorage.getItem(SESSION_KEY);
  if (!stored) return null;

  try {
    const session = JSON.parse(stored);
    if (
      typeof session?.token === 'string'
      && typeof session?.user?.id === 'string'
      && typeof session.user.role === 'string'
    ) {
      return session;
    }
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
  sessionStorage.removeItem(SESSION_KEY);
  return null;
}

export function getToken() {
  return getSession()?.token ?? null;
}

export function setSession(result) {
  if (
    typeof result?.token !== 'string'
    || typeof result?.user?.id !== 'string'
    || typeof result.user.role !== 'string'
  ) {
    throw new TypeError('The authentication response is incomplete');
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    token: result.token,
    user: result.user,
  }));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function renderSessionNav() {
  const nav = document.querySelector('[data-session-nav]');
  if (!nav) return;

  const session = getSession();
  const links = session
    ? [
      el('a', { className: 'header-link', href: '/' }, 'Browse events'),
      el('a', { className: 'header-link', href: '/tickets.html' }, 'My tickets'),
      ...(session.user.role === 'organizer'
        ? [el('a', { className: 'header-link', href: '/organizer.html' }, 'Organizer')]
        : []),
      ...(session.user.role === 'staff'
        ? [el('a', { className: 'header-link', href: '/checkin.html' }, 'Check-in')]
        : []),
      el('button', {
        className: 'header-link header-button',
        type: 'button',
        onclick: () => {
          clearSession();
          window.location.assign('/');
        },
      }, 'Sign out'),
    ]
    : [el('a', { className: 'header-link', href: '/login.html' }, 'Sign in / Sign up')];

  nav.replaceChildren(...links);
}
