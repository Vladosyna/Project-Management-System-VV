// Starts PostgreSQL, migrates, invites the first admin, loads the seed, then the API and the web app.
// The invitation token reaches the tests through process.env (workers inherit it).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapAdmin } from '@ocs/core/identity';
import { systemActor } from '@ocs/core/kernel';
import { createRuntime, migrateDatabase } from '@ocs/core/runtime';
import { syncTickets } from '@ocs/core/tickets';
import { loadSeed } from '@ocs/seed';
import { createTestDatabase, startPostgresServer } from '@ocs/testing';
import { API_PORT, MARKET_API_PORT, WEB_PORT } from './playwright.config.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const webOrigin = `http://localhost:${String(WEB_PORT)}`;
export const ADMIN_EMAIL = 'person01@example.test';

async function waitFor(url: string, child: ChildProcess): Promise<void> {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`${url}: process exited with ${String(child.exitCode)}`);
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`${url} did not start`);
}

function stop(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    child.once('exit', () => {
      resolve();
    });
    child.kill();
  });
}

function start(command: string, args: string[], env: Record<string, string>): ChildProcess {
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  return child;
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const server = await startPostgresServer();
  const db = await createTestDatabase(server.url);
  await migrateDatabase(db.url);

  const auth = { secret: randomBytes(32).toString('hex'), baseURL: webOrigin };
  const runtime = createRuntime({ databaseUrl: db.url, auth });
  const invite = await runtime.kernel.execute(
    bootstrapAdmin,
    systemActor('e2e'),
    { email: ADMIN_EMAIL },
    'system',
  );
  // The guide's screenshots tell their own story (guide/story.ts) on an empty database.
  const guide = process.env.OCS_GUIDE === '1';
  if (!guide) await loadSeed(runtime.kernel); // the anonymised seed world (F0.11: e2e sees the seed)
  // Two platform tickets as the worker would read them (D-65), anonymised.
  const ticket = (externalId: string, title: string) => ({
    ...{ externalId, title, description: null, category: null, priority: 'P1', status: 'ASSIGNED' },
    ...{ platformName: null, accountName: 'account-a', storeRef: null, storeName: 'Store A' },
    ...{ storeCode: 'A-1', deviceSn: null, handlerName: null, reopenCount: 0, deadline: null },
    ...{ ticketCreatedAt: '2026-11-28T10:00:00Z', ticketResolvedAt: null, ticketClosedAt: null },
  });
  const tickets = [ticket('9001', 'Counts lower than expected'), ticket('9002', 'No data since Monday')];
  if (!guide)
    await runtime.kernel.execute(syncTickets, systemActor('e2e'), { center: 'eu', tickets }, 'system');
  await runtime.close();
  process.env.OCS_E2E_INVITE_TOKEN = invite.token;
  process.env.OCS_E2E_ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.OCS_E2E_DATABASE_URL = db.url;

  // Node itself runs both servers (one process each, no shell): node_modules/.bin entries are shell scripts that
  // Windows cannot spawn, and a shell wrapper would leave the server running when the run stops it.
  const api = start(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], {
    OCS_DATABASE_URL: db.url,
    OCS_AUTH_SECRET: auth.secret,
    OCS_PUBLIC_URL: webOrigin,
    // Audit H1: sign-in limits are per client; each browser context sends its own address (smoke.spec openSections).
    OCS_CLIENT_IP_HEADER: 'X-E2E-Client',
    OCS_FILE_STORE_DIR: path.join(root, 'tools/e2e/test-results/files'),
    PORT: String(API_PORT),
  });
  const codes = path.join(root, 'tools/e2e/test-results/market-codes.txt');
  await mkdir(path.dirname(codes), { recursive: true });
  await writeFile(codes, '');
  process.env.OCS_E2E_CODES_FILE = codes;
  const market = start(process.execPath, ['--import', 'tsx', 'apps/api/src/__tests__/market-server.ts'], {
    OCS_DATABASE_URL: db.url,
    OCS_AUTH_SECRET: auth.secret,
    OCS_PUBLIC_URL: webOrigin,
    OCS_E2E_CODES_FILE: codes,
    OCS_FILE_STORE_DIR: path.join(root, 'tools/e2e/test-results/files'),
    PORT: String(MARKET_API_PORT),
  });
  const vite = path.join(root, 'apps/web/node_modules/vite/bin/vite.js');
  // The built app, as it is deployed: with its content security policy, which the development server does not have.
  const app = ['--config', 'apps/web/vite.config.ts', 'apps/web'];
  execFileSync(process.execPath, [vite, 'build', '--logLevel', 'error', ...app], {
    cwd: root,
    stdio: 'inherit',
  });
  const web = start(process.execPath, [vite, 'preview', ...app], {
    OCS_API_URL: `http://localhost:${String(API_PORT)}`,
    PORT: String(WEB_PORT),
  });
  await waitFor(`http://localhost:${String(API_PORT)}/api/me`, api);
  await waitFor(`http://localhost:${String(MARKET_API_PORT)}/api/me`, market);
  await waitFor(webOrigin, web);

  return async () => {
    await Promise.all([stop(web), stop(api), stop(market)]); // before dropping the database the API is connected to
    await db.drop();
    await server.stop();
  };
}
