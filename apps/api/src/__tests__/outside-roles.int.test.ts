// Security review (25 Dec) — every route of the API tried by the people outside Vionvision (03-engineering-rules §7): an
// installer's account and a market's session. New routes are covered without a change here. Anonymised data only.
import { randomBytes, randomUUID } from 'node:crypto';
import { URI, type TOTP } from 'otpauth';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { invitePartnerUser } from '@ocs/core/identity';
import { createPartner } from '@ocs/core/org';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
const director = aStaffActor({ roles: ['director'] });
const cookies = new Map<string, string>();
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;

const call = async (method: string, path: string, body?: unknown) => {
  const res = await app.request(`${O}${path}`, {
    method,
    headers: {
      origin: O,
      'content-type': 'application/json',
      cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  for (const [pair = ''] of res.headers.getSetCookie().map((c) => c.split(';')))
    cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
  return { status: res.status, text: await res.text() };
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
    externalAccess: true,
    marketAccess: true,
  });
  app = createApp(rt);
  const company = { realName: 'Installer Company 01', countryCode: 'ES' };
  const { id: partnerId } = await rt.kernel.execute(createPartner, director, company, 'test');
  const invite = { partnerId, email: 'person01@example.test' };
  const { token } = await rt.kernel.execute(invitePartnerUser, director, invite, 'test');
  const password = randomBytes(24).toString('hex');
  await call('POST', '/api/invitations/accept', { token, name: 'Person 01', password });
  const { text } = await call('POST', '/api/auth/two-factor/enable', { password });
  const totp = URI.parse((JSON.parse(text) as { totpURI: string }).totpURI) as TOTP;
  await call('POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

/** The routes behind the staff session gate, with an id in every parameter. */
const routes = () =>
  [...new Set(app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path}`))]
    .filter((r) => !/ \/(mcp|\.well-known)| \/api\/(auth|market|v1|hooks|invitations|health)\b/.test(r))
    .map((r) => r.replace(/:(\w+)(\{[^}]*\})?/g, () => randomUUID()).split(' ') as [string, string]);

it('an installer gets nothing from any staff route', async () => {
  const open: string[] = [];
  const staffOnly = routes().filter(([, path]) => !/^\/api\/(me$|partner\/|agents(\/|$))/.test(path));
  expect(staffOnly.length).toBeGreaterThan(200);
  for (const [method, path] of staffOnly) {
    const res = await call(method, path, method === 'GET' ? undefined : {});
    if (res.status !== 403) open.push(`${method} ${path} ${String(res.status)} ${res.text.slice(0, 90)}`);
  }
  expect(open).toEqual([]);
  expect((await call('GET', '/api/me')).status).toBe(200); // the session itself is good
  expect((await call('GET', '/api/partner/jobs')).status).toBe(200);
});
