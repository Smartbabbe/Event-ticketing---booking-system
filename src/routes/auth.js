import { DomainError } from '../domain/errors.js';
import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, { authService, tokenSecret }) {
  router.add('POST', '/api/auth/signup', ({ body }) => {
    if (
      body !== null
      && typeof body === 'object'
      && Object.hasOwn(body, 'role')
      && body.role !== 'attendee'
    ) {
      throw new DomainError('FORBIDDEN', 'Public signup is limited to attendee accounts');
    }
    return authService.signup({ ...body, role: 'attendee' });
  });
  router.add('POST', '/api/auth/login', ({ body }) => authService.login(body));
  router.add('GET', '/api/auth/me', ({ headers }) => {
    const user = requireUser(headers, tokenSecret);
    return authService.me(user.id);
  });
}
