// PC AC1/AC3 (D-83) over HTTP against PostgreSQL: a person of an installer company joins by link, sets up a second factor and
// sees the jobs of that company, nothing else; closed by default. Anonymised data only.
import { randomBytes } from 'node:crypto';
import { URI, type TOTP } from 'otpauth';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { invitePartnerUser } from '@ocs/core/identity';
import { createJob, partnerJobs } from '@ocs/core/installers';
import { Forbidden } from '@ocs/core/kernel';
import { createClient, createPartner, createSite } from '@ocs/core/org';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aPartnerActor, aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
const director = aStaffActor({ roles: ['director'] });
const password = randomBytes(24).toString('hex');
const cookies = new Map<string, string>();
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
let token = '';

const runtime = (externalAccess?: boolean) =>
  createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
    ...(externalAccess === undefined ? {} : { externalAccess }),
  });
const call = async (method: string, path: string, body?: unknown) => {
  const cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await app.request(`${O}${path}`, {
    method,
    headers: { origin: O, 'content-type': 'application/json', cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  for (const [pair = ''] of res.headers.getSetCookie().map((c) => c.split(';')))
    cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
  return { status: res.status, json: await res.json().catch(() => null) };
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = runtime(true);
  app = createApp(rt);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await rt.kernel.execute(createClient, director, client, 'test');
  const place = { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
  const company = async (realName: string) =>
    (await rt.kernel.execute(createPartner, director, { realName, countryCode: 'ES' }, 'test')).id;
  const [mine, other] = [await company('Installer Company 01'), await company('Installer Company 02')];
  for (const [name, partnerId] of [
    ['Store 1', mine],
    ['Store 2', other],
  ] as const) {
    const { id: siteId } = await rt.kernel.execute(createSite, director, { ...place, name }, 'test');
    const job = { siteId, partnerId, scope: 'full', sensorCount: 2 };
    await rt.kernel.execute(createJob, director, job, 'test');
  }
  await runAsOwner(testDb.url, `UPDATE installer_job SET status = 'approved'`);
  const person = { partnerId: mine, email: 'person01@example.test' };
  const agent = { ...director, via: 'mcp:test' };
  await expect(rt.kernel.execute(invitePartnerUser, agent, person, 'mcp')).rejects.toThrow();
  ({ token } = await rt.kernel.execute(invitePartnerUser, director, person, 'test'));
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

it('the invited person joins, sets up the second factor and sees the jobs of the own company only', async () => {
  const joined = await call('POST', '/api/invitations/accept', { token, name: 'Person 01', password });
  expect(joined.status).toBe(201);
  expect((await call('GET', '/api/partner/jobs')).status).toBe(403);
  const enabled = await call('POST', '/api/auth/two-factor/enable', { password });
  const totp = URI.parse((enabled.json as { totpURI: string }).totpURI) as TOTP;
  await call('POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
  expect((await call('GET', '/api/me')).json).toMatchObject({ kind: 'partner', roles: ['partner'] });
  const jobs = await call('GET', '/api/partner/jobs');
  expect(jobs.json).toEqual({
    jobs: [expect.objectContaining({ store: 'Store 1', scope: 'full', sensorCount: 2, status: 'approved' })],
  });
  expect(JSON.stringify(jobs.json)).not.toMatch(/Installer Company|Client A/);
});

it('the pages and actions of staff stay closed to an installer', async () => {
  for (const path of ['/portfolio', '/partners', '/users', '/installation-costs', '/shipments', '/cases'])
    expect([path, (await call('GET', `/api${path}`)).status]).not.toEqual([path, 200]);
  const invite = { email: 'person02@example.test', roles: ['pm'] };
  expect((await call('POST', '/api/users/invitations', invite)).status).toBe(403);
});

it('is closed by default: an installer account has no right', async () => {
  const closed = runtime();
  expect(closed.externalAccess).toBe(false);
  const installer = aPartnerActor([]);
  await expect(closed.kernel.read(partnerJobs, installer, {})).rejects.toBeInstanceOf(Forbidden);
  await closed.close();
});
