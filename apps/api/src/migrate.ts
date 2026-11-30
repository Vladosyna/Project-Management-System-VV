// Deployment step: applies pending database migrations, then exits. Run before starting a new version of the API and
// the worker (infra/pilot). Usage: OCS_DATABASE_URL=… pnpm --filter @ocs/api migrate
import { migrateDatabase } from '@ocs/core/runtime';

const url = process.env.OCS_DATABASE_URL;
if (!url) {
  console.error('usage: OCS_DATABASE_URL=… migrate');
  process.exit(2);
}
await migrateDatabase(url);
console.log(JSON.stringify({ level: 'info', msg: 'migrations applied' }));
