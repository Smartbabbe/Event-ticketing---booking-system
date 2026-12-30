import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { seedSampleEvents } from '../src/db/sampleData.js';

const repository = createSqliteRepository();

try {
  const added = await seedSampleEvents(repository);
  console.log(added === 0 ? 'Seed data is already present.' : `Seeded ${added} events.`);
} finally {
  repository.close();
}
