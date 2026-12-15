// Audit H2 (14 Dec): the session/MFA gate on /api cannot be skipped — every route behind it answers 401 without a
// session, whatever its method and path. The public routes are listed by name; a new one must be added here on
// purpose.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const ORIGIN = 'http://localhost:3000';
/** Reachable without a session: health, auth, the DHL hook (token), REST for agents (bearer), invitation accept. */
const PUBLIC = [
  /^\/api\/health$/,
  /^\/api\/auth\//,
  /^\/api\/hooks\//,
  /^\/api\/v1\//,
  /^\/api\/invitations\/accept$/,
];
const ID = '01900000-0000-7000-8000-000000000000';

let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: ORIGIN },
  });
  app = createApp(rt);
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

describe('the /api gate (audit H2)', () => {
  it('answers 401 without a session on every gated route', async () => {
    const routes = app.routes.filter(
      (r) => r.method !== 'ALL' && r.path.startsWith('/api/') && !PUBLIC.some((p) => p.test(r.path)),
    );
    expect(routes.length).toBeGreaterThan(50);
    const open: string[] = [];
    for (const r of routes) {
      const path = r.path.replace(/:[A-Za-z]+/g, ID);
      const res = await app.request(`${ORIGIN}${path}`, {
        method: r.method,
        headers: { origin: ORIGIN, 'content-type': 'application/json' },
        ...(r.method === 'GET' || r.method === 'HEAD' ? {} : { body: '{}' }),
      });
      if (res.status !== 401) open.push(`${r.method} ${r.path} → ${String(res.status)}`);
    }
    expect(open).toEqual([]);
  });
});

describe('GET /api/health', () => {
  it('answers 200 while the database answers and 503 when it does not, without a session or any detail', async () => {
    const up = await app.request(`${ORIGIN}/api/health`);
    expect([up.status, await up.json()]).toEqual([200, { ok: true }]);

    const broken = createRuntime({
      databaseUrl: 'postgres://nobody@127.0.0.1:1/none',
      auth: { secret: randomBytes(32).toString('hex'), baseURL: ORIGIN },
    });
    const down = await createApp(broken).request(`${ORIGIN}/api/health`);
    expect([down.status, await down.json()]).toEqual([503, { ok: false }]);
    await broken.close();
  });
});
