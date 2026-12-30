// The starting point: `npm start` runs this file.
// app.js BUILDS the server; this file SWITCHES IT ON.
// Keeping them apart lets the tests build a server on their own port.

import { createApp, defaultRouter } from './http/app.js';
import { readConfig } from './config.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { createMaintenanceJob } from './jobs/maintenance.js';
import { MAINTENANCE_INTERVAL_MS } from './lib/durations.js';
import { systemClock } from './lib/clock.js';
import { seedSampleEvents } from './db/sampleData.js';

const { port, databasePath, tokenSecret, ticketTokenSecret } = readConfig();
const repository = createSqliteRepository(databasePath);
const seededEvents = await seedSampleEvents(repository, { onlyWhenEmpty: true });
if (seededEvents > 0) console.log(`Added ${seededEvents} sample events to the empty database.`);
const server = createApp({
  router: defaultRouter({ repository, tokenSecret, ticketTokenSecret, clock: systemClock }),
});
const maintenance = createMaintenanceJob({ repository, clock: systemClock });
const runMaintenance = () => {
  maintenance.run().catch((error) => console.error('Maintenance job failed:', error));
};
const maintenanceTimer = setInterval(runMaintenance, MAINTENANCE_INTERVAL_MS);
maintenanceTimer.unref();
runMaintenance();

server.on('close', () => {
  clearInterval(maintenanceTimer);
  repository.close();
});
server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});