export function createRateLimiter({ limit, windowMs, now = Date.now } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('limit must be a positive whole number');
  }
  if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError('windowMs must be a positive whole number');
  }
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  const attemptsByKey = new Map();
  const maximumKeys = 10000;

  function prune(currentTime) {
    const cutoff = currentTime - windowMs;
    for (const [key, attempts] of attemptsByKey) {
      if (attempts.length === 0 || attempts[attempts.length - 1] <= cutoff) {
        attemptsByKey.delete(key);
      }
    }
    while (attemptsByKey.size >= maximumKeys) {
      attemptsByKey.delete(attemptsByKey.keys().next().value);
    }
  }

  return {
    consume(key) {
      if (typeof key !== 'string' || key.trim() === '') {
        throw new TypeError('rate-limit key must be a non-empty string');
      }
      const currentTime = now();
      if (!Number.isSafeInteger(currentTime) || currentTime < 0) {
        throw new TypeError('rate-limit clock must return a non-negative integer');
      }
      const cutoff = currentTime - windowMs;
      const attempts = (attemptsByKey.get(key) ?? []).filter((time) => time > cutoff);
      if (attempts.length >= limit) {
        attemptsByKey.set(key, attempts);
        return {
          allowed: false,
          retryAfterMs: Math.max(0, attempts[0] + windowMs - currentTime),
        };
      }

      if (!attemptsByKey.has(key)) prune(currentTime);
      attempts.push(currentTime);
      attemptsByKey.set(key, attempts);
      return { allowed: true, retryAfterMs: 0 };
    },
  };
}
