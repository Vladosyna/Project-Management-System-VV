// Admin: users and their roles over HTTP against PostgreSQL — granted and revoked by an audited command.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { URI, type TOTP } from 'otpauth';
import { bootstrapAdmin } from '@ocs/core/identity';
import { systemActor } from '@ocs/core/kernel';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
const jar = new Map<string, string>();

const request = async (
  target: ReturnType<typeof createApp>,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) => {
  const h = new Headers({ origin: O, 'content-type': 'application/json', ...headers });
  if (jar.size && !h.has('authorization')) h.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
  const res = await target.request(`${O}${path}`, {
    method,
    headers: h,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  for (const [k, ...v] of res.headers.getSetCookie().map((c) => (c.split(';')[0] ?? '').split('='))) {
    if (k) jar.set(k, v.join('='));
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, json };
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
  });
  app = createApp(rt);
  const inv = await rt.kernel.execute(
    bootstrapAdmin,
    systemActor('install'),
    { email: 'person01@example.test' },
    'system',
  );
  await request(app, 'POST', '/api/invitations/accept', {
    token: inv.token,
    name: 'Person 01',
    password: 'correct horse battery staple',
  });
  const enabled = await request(app, 'POST', '/api/auth/two-factor/enable', {
    password: 'correct horse battery staple',
  });
  const totp = URI.parse(String(enabled.json?.totpURI)) as TOTP;
  await request(app, 'POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

describe('an admin sets staff roles (Vlad, 8 Dec)', () => {
  let me = '';

  it('lists the users with their active roles', async () => {
    const r = await request(app, 'GET', '/api/admin/users');
    expect(r.status).toBe(200);
    const users = r.json as unknown as { id: string; roles: string[] }[];
    me = users[0]?.id ?? '';
    expect(users).toEqual([expect.objectContaining({ roles: ['admin'], mfaEnabled: true })]);
  });

  it('an admin may grant roles to themselves; the change is audited and applies at once', async () => {
    const r = await request(app, 'POST', `/api/admin/users/${me}/roles`, { roles: ['admin', 'director'] });
    expect([r.status, r.json?.roles]).toEqual([200, ['admin', 'director']]);
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE command = 'identity.user.assignRoles' AND object_id = $1`,
        [me],
      ),
    ).toBe(1);
    expect((await request(app, 'GET', '/api/me')).json?.roles).toEqual(['admin', 'director']);
  });

  it('a removed role is revoked, never deleted', async () => {
    expect((await request(app, 'POST', `/api/admin/users/${me}/roles`, { roles: ['admin'] })).status).toBe(
      200,
    );
    expect(
      await countRows(
        testDb.url,
        `auth.user_role WHERE user_id = $1 AND role = 'director' AND revoked_at IS NOT NULL`,
        [me],
      ),
    ).toBe(1);
  });

  it('the last admin keeps the role; external roles are refused here', async () => {
    expect((await request(app, 'POST', `/api/admin/users/${me}/roles`, { roles: ['director'] })).status).toBe(
      409,
    );
    expect((await request(app, 'POST', `/api/admin/users/${me}/roles`, { roles: ['client'] })).status).toBe(
      400,
    );
  });
});
