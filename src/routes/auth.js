import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, { authService, tokenSecret }) {
  router.add('POST', '/api/auth/signup', ({ body }) => authService.signup(body));
  router.add('POST', '/api/auth/login', ({ body }) => authService.login(body));
  router.add('GET', '/api/auth/me', ({ headers }) => {
    const user = requireUser(headers, tokenSecret);
    return authService.me(user.id);
  });
}
