import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function requireUser(headers, tokenSecret = process.env.TOKEN_SECRET) {
  const authorization = headers?.authorization;
  const match = typeof authorization === 'string'
    ? /^Bearer\s+([^\s]+)$/i.exec(authorization)
    : null;
  if (!match) {
    throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
  }

  const claims = verifyToken(match[1], tokenSecret);
  return {
    id: claims.sub,
    email: claims.email,
    role: claims.role,
  };
}

export function requireRole(headers, role, tokenSecret = process.env.TOKEN_SECRET) {
  const user = requireUser(headers, tokenSecret);
  if (user.role !== role) {
    throw new DomainError('FORBIDDEN', `The ${role} role is required`);
  }
  return user;
}
