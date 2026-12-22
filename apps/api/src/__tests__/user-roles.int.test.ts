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
const mailed: string[][] = [];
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
  // D-73: the mail server takes the reset link and refuses the invitation.
  app = createApp(rt, {
    mailer: {
      sendCode: () => Promise.resolve(false),
      sendLink: (kind, to, link) => {
        mailed.push([kind, to, link]);
        return Promise.resolve(kind === 'reset');
      },
    },
  });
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

describe('an admin resets the access of a staff user who cannot sign in (Vlad, 8 Dec)', () => {
  const other = new Map<string, string>();
  const asOther = async (path: string, body: unknown) => {
    const saved = new Map(jar);
    jar.clear();
    for (const [k, v] of other) jar.set(k, v);
    const r = await request(app, 'POST', path, body);
    other.clear();
    for (const [k, v] of jar) other.set(k, v);
    jar.clear();
    for (const [k, v] of saved) jar.set(k, v);
    return r;
  };
  let userId = '';
  let link = '';

  it('the admin gets a one-time link; their own account is refused; the issue is audited', async () => {
    const inv = await request(app, 'POST', '/api/users/invitations', {
      email: 'person02@example.test',
      roles: ['pm'],
    });
    // The invitation stands and the link is still shown when the mail did not go out.
    expect(inv.json?.emailed).toBe(false);
    const token = String(inv.json?.link).split('#')[1];
    const joined = await asOther('/api/invitations/accept', {
      token,
      name: 'Person 02',
      password: 'first password 12',
    });
    userId = String(joined.json?.userId);
    const users = (await request(app, 'GET', '/api/admin/users')).json as unknown as { id: string }[];
    const me = users.find((u) => u.id !== userId)?.id ?? '';
    expect((await request(app, 'POST', `/api/admin/users/${me}/reset`)).status).toBe(400);

    const r = await request(app, 'POST', `/api/admin/users/${userId}/reset`);
    expect(r.status).toBe(201);
    link = String(r.json?.link);
    expect(link).toMatch(/\/accept-invitation#/);
    expect(r.json?.emailed).toBe(true);
    expect(mailed.at(-1)).toEqual(['reset', 'person02@example.test', link]);
    expect((await request(app, 'POST', `/api/admin/users/${userId}/reset`)).status).toBe(409);
    // A refused command mails nothing: one invitation, one reset.
    expect(mailed).toHaveLength(2);
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE command = 'identity.user.resetAccess' AND object_id = $1`,
        [userId],
      ),
    ).toBe(1);
  });

  it('the person sets a new password with the link once; the old one stops working, roles stay', async () => {
    const token = link.split('#')[1];
    const body = { token, name: 'Person 02', password: 'second password 12' };
    expect((await asOther('/api/invitations/accept', body)).status).toBe(201);
    expect((await asOther('/api/invitations/accept', body)).status).toBe(404);
    const signIn = (password: string) =>
      asOther('/api/auth/sign-in/email', { email: 'person02@example.test', password });
    expect((await signIn('first password 12')).status).toBe(401);
    expect((await signIn('second password 12')).status).toBe(200);
    expect(
      await countRows(
        testDb.url,
        `auth.user_role WHERE user_id = $1 AND role = 'pm' AND revoked_at IS NULL`,
        [userId],
      ),
    ).toBe(1);
  });

  it('ended access stops the open session and sign-in at once; restored, the roles are back (ADR-002 §5)', async () => {
    const signIn = () =>
      asOther('/api/auth/sign-in/email', {
        email: 'person02@example.test',
        password: 'second password 12',
      });
    const session = async () => {
      const cookie = [...other].map(([k, v]) => `${k}=${v}`).join('; ');
      return (await app.request(`${O}/api/me`, { headers: { cookie } })).status;
    };
    const access = (id: string, what: 'end' | 'restore', reason = 'Left the company') =>
      request(app, 'POST', `/api/admin/users/${id}/access/${what}`, { reason });
    const users = async () =>
      (await request(app, 'GET', '/api/admin/users')).json as unknown as {
        id: string;
        archived: boolean;
        roles: string[];
      }[];
    const me = (await users()).find((u) => u.id !== userId)?.id ?? '';
    // A full session: password and TOTP.
    const enabled = await asOther('/api/auth/two-factor/enable', { password: 'second password 12' });
    const totp = URI.parse(String(enabled.json?.totpURI)) as TOTP;
    await asOther('/api/auth/two-factor/verify-totp', { code: totp.generate() });
    expect(await session()).toBe(200);
    // An open reset link must not be a way back in.
    const reset = await request(app, 'POST', `/api/admin/users/${userId}/reset`);
    expect((await access(userId, 'end', ' ')).status).toBe(400);
    expect((await access(me, 'end')).status).toBe(400);
    expect((await access(userId, 'end')).status).toBe(200);
    expect((await access(userId, 'end')).status).toBe(409);
    expect(await session()).toBe(401);
    expect((await signIn()).status).not.toBe(200);
    const token = String(reset.json?.link).split('#')[1];
    const body = { token, name: 'Person 02', password: 'third password 123' };
    expect((await asOther('/api/invitations/accept', body)).status).toBe(404);
    expect((await users()).find((u) => u.id === userId)).toMatchObject({ archived: true, roles: ['pm'] });
    expect((await access(userId, 'restore', 'Back')).status).toBe(200);
    expect((await signIn()).status).toBe(200);
  });
});
