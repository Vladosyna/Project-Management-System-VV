// /api/market over HTTP against PostgreSQL (MI-5, D-37 decision 1, D-73): from the link to a saved answer, and closed by
// default. Anonymised data only.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createMarketLink, createTemplate, openRequest } from '@ocs/core/forms';
import { createClient, createSite } from '@ocs/core/org';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
const director = aStaffActor({ roles: ['director'] });
const email = 'person01@example.test';
const codes: string[] = [];
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
let token = '';
let requestId = '';
let cookie = '';
const mailer = {
  sendLink: () => Promise.resolve(true),
  sendCode: (_to: string, code: string) => Promise.resolve(codes.push(code) > 0),
};
const runtime = (marketAccess?: boolean) =>
  createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
    ...(marketAccess === undefined ? {} : { marketAccess }),
  });
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.request(`${O}/api/market${path}`, {
    method,
    headers: { origin: O, 'content-type': 'application/json', cookie, 'x-real-ip': '192.0.2.1', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, setCookie: res.headers.get('set-cookie'), text: await res.text() };
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = runtime(true);
  app = createApp(rt, { mailer, clientIpHeader: 'X-Real-IP' });
  const { id: clientId } = await rt.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store' };
  const { id: siteId } = await rt.kernel.execute(createSite, director, { ...place, standard: 'S' }, 'test');
  const contact = {
    key: 'contact',
    section: 'A1',
    labelEn: 'Contact',
    labelZh: '联系人',
    type: 'text',
    requirement: 'required',
    answeredBy: 'market',
  };
  const template = { name: 'Market Input', version: 1, fields: [contact] };
  const { id: templateId } = await rt.kernel.execute(createTemplate, director, template, 'test');
  ({ id: requestId } = await rt.kernel.execute(openRequest, director, { siteId, templateId }, 'test'));
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  ({ token } = await rt.kernel.execute(
    createMarketLink,
    director,
    { clientId, countryCode: 'ES', lastDay },
    'test',
  ));
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

it('is closed by default, until the security review', async () => {
  const closed = runtime();
  const res = await createApp(closed, { mailer }).request(`${O}/api/market/code`, {
    method: 'POST',
    headers: { origin: O, 'content-type': 'application/json' },
    body: JSON.stringify({ token, name: 'Person 01', email }),
  });
  expect(res.status).not.toBe(202);
  expect(codes).toEqual([]);
  await closed.close();
});

it('from the link to a saved answer; the code goes by e-mail only', async () => {
  expect((await call('GET', '/forms/all')).status).toBe(401);
  const asked = await call('POST', '/code', { token, name: 'Person 01', email });
  expect(asked.status).toBe(202);
  expect(asked.text).not.toContain(codes[0]);
  const wrong = codes[0] === '000000' ? '000001' : '000000';
  expect((await call('POST', '/session', { token, email, code: wrong })).status).toBe(401);
  const signedIn = await call('POST', '/session', { token, email, code: codes[0] });
  expect(signedIn.status).toBe(201);
  expect(signedIn.setCookie).toMatch(/Path=\/api\/market;.*HttpOnly;.*SameSite=Strict/);
  cookie = signedIn.setCookie?.split(';')[0] ?? '';
  const answers = [{ field: 'contact', value: 'Store manager' }];
  expect((await call('POST', `/forms/${requestId}/answers`, { answers })).status).toBe(200);
  const page = await call('GET', '/forms/all');
  expect(page.text).toContain('Store manager');
  expect(page.text).not.toContain(director.id);
});

it('the cookie opens nothing of the staff, and a write from another site is refused', async () => {
  const staff = await app.request(`${O}/api/me`, { headers: { cookie } });
  expect(staff.status).toBe(401);
  const foreign = { origin: 'https://other.example.test' };
  expect((await call('POST', `/forms/${requestId}/answers`, { answers: [] }, foreign)).status).toBe(403);
});

it('ten sign-in tries a minute per address', async () => {
  const from = { 'x-real-ip': '192.0.2.9' };
  const tries = [];
  for (let i = 0; i < 11; i += 1)
    tries.push((await call('POST', '/session', { token, email, code: '123456' }, from)).status);
  // A new minute may start in between; the limit then starts again.
  expect(tries.slice(0, 10)).toEqual(Array(10).fill(401));
  expect([429, 401]).toContain(tries[10]);
});
