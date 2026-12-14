// All settings read from the environment live here, in one place.

import path from 'node:path';

export function readConfig(env = process.env) {
  // Use the PORT environment variable if it is set, otherwise 3000.
  const port = Number(env.PORT || 3000);

  // Fail early with a clear message if someone types PORT=banana.
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a number from 0 to 65535, got "${env.PORT}"`);
  }

  const configuredDatabasePath = env.DATABASE_PATH || path.resolve('data', 'ticketing.db');
  const databasePath = configuredDatabasePath === ':memory:'
    ? configuredDatabasePath
    : path.resolve(configuredDatabasePath);

  const tokenSecret = env.TOKEN_SECRET;
  if (typeof tokenSecret !== 'string' || Buffer.byteLength(tokenSecret, 'utf8') < 32) {
    throw new Error('TOKEN_SECRET must be set to a value of at least 32 bytes');
  }

  const ticketTokenSecret = env.TICKET_TOKEN_SECRET;
  if (
    typeof ticketTokenSecret !== 'string'
    || Buffer.byteLength(ticketTokenSecret, 'utf8') < 32
  ) {
    throw new Error('TICKET_TOKEN_SECRET must be set to a value of at least 32 bytes');
  }
  if (ticketTokenSecret === tokenSecret) {
    throw new Error('TICKET_TOKEN_SECRET must be different from TOKEN_SECRET');
  }

  return { port, databasePath, tokenSecret, ticketTokenSecret };
}