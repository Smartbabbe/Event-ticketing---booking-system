import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

const ROLES = new Set(['attendee', 'organizer', 'staff']);

function requireRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('VALIDATION', `${field} must be an object`);
  }
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw new DomainError('VALIDATION', 'email must be a valid email address');
  }
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError('VALIDATION', 'email must be a valid email address');
  }
  return email;
}

function safeUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

function invalidCredentials() {
  return new DomainError('INVALID_CREDENTIALS', 'Email or password is incorrect');
}

export function createAuthService(repository, tokenSecret = process.env.TOKEN_SECRET) {
  return {
    async signup(input) {
      requireRecord(input, 'signup');
      const email = normalizeEmail(input.email);
      if (typeof input.password !== 'string' || Array.from(input.password).length < 8) {
        throw new DomainError('VALIDATION', 'password must contain at least 8 characters');
      }

      const role = input.role ?? 'attendee';
      if (typeof role !== 'string' || !ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'role must be attendee, organizer or staff');
      }

      const passwordHash = await hashPassword(input.password);
      const user = await repository.createUser({
        id: newId(),
        email,
        passwordHash,
        role,
      });
      if (!user) throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists');

      const publicUser = safeUser(user);
      return {
        user: publicUser,
        token: signToken({ sub: publicUser.id, email: publicUser.email, role: publicUser.role }, tokenSecret),
      };
    },

    async login(input) {
      requireRecord(input, 'login');
      if (typeof input.email !== 'string' || typeof input.password !== 'string') {
        throw invalidCredentials();
      }

      const email = input.email.trim().toLowerCase();
      const user = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? await repository.getUserByEmail(email)
        : null;
      if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
        throw invalidCredentials();
      }

      const publicUser = safeUser(user);
      return {
        user: publicUser,
        token: signToken({ sub: publicUser.id, email: publicUser.email, role: publicUser.role }, tokenSecret),
      };
    },

    async me(userId) {
      const user = await repository.getUserById(userId);
      if (!user) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
      return { user: safeUser(user) };
    },
  };
}
