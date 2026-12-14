// All settings read from the environment live here, in one place.

export function readConfig(env = process.env) {
  // Use the PORT environment variable if it is set, otherwise 3000.
  const port = Number(env.PORT || 3000);

  // Fail early with a clear message if someone types PORT=banana.
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a number from 0 to 65535, got "${env.PORT}"`);
  }

  return { port };
}