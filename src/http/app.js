// The web server. Its only job is TRANSLATION:
// HTTP request in  ->  call some code  ->  HTTP response out.
// No business rules belong in this file.

import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError } from '../domain/errors.js';
import { createApiRouter } from './apiRoutes.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createRateLimiter } from '../lib/rateLimit.js';

// The public/ folder, found relative to THIS file, so it works no matter
// which folder you start the server from.
const DEFAULT_PUBLIC_DIR = fileURLToPath(new URL('../../public/', import.meta.url));

const MAX_BODY_BYTES = 1_000_000; // about 1 MB

// Which HTTP status each of our error codes turns into.
// 400 = bad input, 404 = not found, 409 = clashes with the current state.
const STATUS_BY_CODE = {
  VALIDATION: 400,
  BAD_JSON: 400,
  NOT_FOUND: 404,
  SOLD_OUT: 409,
  NOT_SOLD_OUT: 409,
  ALREADY_ON_WAITLIST: 409,
  OFFER_EXPIRED: 409,
  BOOKING_EXPIRED: 409,
  EVENT_STARTED: 409,
  INVALID_STATE: 409,
  INVALID_TRANSITION: 409,
  PAYMENT_DECLINED: 402,
  UNAUTHORIZED: 401,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  EMAIL_TAKEN: 409,
  FORBIDDEN: 403,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INVALID: 400,
  DUPLICATE_SCAN: 409,
};

// Tells the browser what kind of file it is receiving.
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

// The routes the server has today. Build 4 adds the real API routes.
export function defaultRouter(options) {
  const router = createApiRouter(options);
  router.add('GET', '/health', () => ({ status: 'ok' }));
  return router;
}

export function createApp({
  router = defaultRouter(),
  publicDir = DEFAULT_PUBLIC_DIR,
  rateLimiters,
} = {}) {
  const loginLimiter = rateLimiters?.login ?? createRateLimiter({
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  const checkinLimiter = rateLimiters?.checkin ?? createRateLimiter({
    limit: 30,
    windowMs: 60 * 1000,
  });

  // This function runs once for every request.
  return createServer(async (req, res) => {
    applySecurityHeaders(res);
    try {
      const pathname = new URL(
        `http://localhost${req.url.startsWith('/') ? req.url : '/'}`,
      ).pathname;
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const ip = req.socket.remoteAddress ?? 'unknown';
      if (method === 'POST' && pathname === '/api/auth/login') {
        enforceRateLimit(loginLimiter, ip, res);
      } else if (method === 'POST' && pathname === '/api/checkin') {
        enforceRateLimit(checkinLimiter, ip, res);
      }
      await handle(req, res, router, publicDir);
    } catch (error) {
      // ONE place for errors, so every error response has the same shape.
      sendError(res, error);
    }
  });
}

function enforceRateLimit(limiter, ip, response) {
  const result = limiter.consume(ip);
  if (result.allowed) return;
  response.setHeader('Retry-After', String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
  throw new DomainError('RATE_LIMITED', 'Too many attempts. Try again later.');
}

async function handle(req, res, router, publicDir) {
  // Split "/api/events?city=Lagos" into a path and a query string.
  const url = new URL(`http://localhost${req.url.startsWith('/') ? req.url : '/'}`);

  // HEAD means "GET, but without the body". Node leaves the body out for us.
  const method = req.method === 'HEAD' ? 'GET' : req.method;

  // Only these methods send data to the server.
  const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readJson(req) : undefined;

  // 1. Is there a route for this?
  const found = router.match(method, url.pathname);
  if (found) {
    const result = await found.handler({
      params: found.params,
      query: url.searchParams,
      body,
      headers: req.headers,
    });
    return sendJson(res, 200, result);
  }

  // 2. Anything under /api that has no route does not exist.
  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');

  // 3. Otherwise it may be a file in public/.
  if (!isApi && method === 'GET') {
    return serveFile(res, url.pathname, publicDir);
  }

  throw new DomainError('NOT_FOUND', 'Not found');
}

// The request body arrives in pieces ("chunks"). Join them, then parse.
async function readJson(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    // Stop storing once it is too big, so nobody can fill up our memory.
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) {
    throw new DomainError('PAYLOAD_TOO_LARGE', 'The request body is too large');
  }

  const text = Buffer.concat(chunks).toString('utf8');
  if (text === '') return undefined; // no body is fine

  try {
    return JSON.parse(text);
  } catch {
    throw new DomainError('BAD_JSON', 'The request body is not valid JSON');
  }
}

// True when `file` is somewhere inside `folder`.
function isInside(folder, file) {
  const relative = path.relative(folder, file);
  return relative !== '' && relative !== '..'
    && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function serveFile(res, pathname, publicDir) {
  const notFound = new DomainError('NOT_FOUND', 'Not found');
  let file;
  let content;

  try {
    const wanted = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
    const root = await realpath(publicDir);
    // realpath works out every ".." and shortcut, giving the TRUE location.
    file = await realpath(path.join(root, wanted));

    // Security check: refuse anything outside public/ (a "path traversal" attack).
    if (!isInside(root, file)) throw notFound;

    content = await readFile(file);
  } catch {
    // Missing file, a folder, a bad URL or an escape attempt: all look the same,
    // so an attacker learns nothing about what is on the computer.
    throw notFound;
  }

  const type = CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': content.length });
  res.end(content);
}

function sendJson(res, status, data) {
  const text = JSON.stringify(data ?? null);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
  });
  res.end(text);
}

function sendError(res, error) {
  // "Expected" errors are ones we threw on purpose and know a status for.
  const expected = error instanceof DomainError && Object.hasOwn(STATUS_BY_CODE, error.code);

  // Anything else is a bug. Print the details for US, in the terminal only.
  if (!expected) console.error(error);

  // The client never sees a stack trace, only a code and a message.
  sendJson(res, expected ? STATUS_BY_CODE[error.code] : 500, {
    error: {
      code: expected ? error.code : 'INTERNAL_ERROR',
      message: expected ? error.message : 'Something went wrong',
    },
  });
}