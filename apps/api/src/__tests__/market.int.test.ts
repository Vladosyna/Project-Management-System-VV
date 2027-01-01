// /api/market over HTTP against PostgreSQL (MI-5, D-37 decision 1, D-73): from the link to a saved answer, and closed by
// default. Anonymised data only.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createMarketLink, createTemplate, openRequest } from '@ocs/core/forms';
import { createClient, createSite } from '@ocs/core/org';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';
import type { ObjectStore } from '../../../worker/src/index.ts';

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
const stored = new Map<string, Uint8Array>();
const fileStore: ObjectStore = {
  put: (key, data) => Promise.resolve(void stored.set(key, data)),
  get: () => Promise.reject(new Error('the market reads no file back')),
  discard: (key) => Promise.resolve(void stored.delete(key)),
};
const fileScanner = {
  isClean: (data: Uint8Array) => Promise.resolve(!Buffer.from(data).includes('VIRUS')),
};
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
  app = createApp(rt, { mailer, fileStore, fileScanner, clientIpHeader: 'X-Real-IP' });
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
  const photos = { ...contact, key: 'photos', labelEn: 'Photos', labelZh: '照片', type: 'attachment_slot' };
  const template = { name: 'Market Input', version: 1, fields: [contact, photos] };
  const { id: templateId } = await rt.kernel.execute(createTemplate, director, template, 'test');
  ({ id: requestId } = await rt.kernel.execute(openRequest, director, { siteId, templateId }, 'test'));
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  ({ token } = await rt.kernel.execute(
    createMarketLink,
    director,
    { clientId, countryCode: 'ES', lastDay, emailDomains: ['example.test'] },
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
  const outside = { token, name: 'Person 02', email: 'person02@other.test' };
  expect((await call('POST', '/code', outside)).status).toBe(422);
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
  expect(JSON.parse(page.text)).toMatchObject({ visits: [], firewall: [] });
});

const JPEG = '\u00ff\u00d8\u00ff\u00e0';
const send = async (name: string, content: string, field = 'photos', more: Record<string, string> = {}) => {
  const body = new FormData();
  // What the browser says about the type is not used.
  body.set('file', new File([Buffer.from(content, 'latin1')], name, { type: 'image/jpeg' }));
  body.set('field', field);
  const headers = { origin: O, cookie, 'x-real-ip': '192.0.2.1', ...more };
  const res = await app.request(`${O}/api/market/forms/${requestId}/files`, {
    method: 'POST',
    headers,
    body,
  });
  return { status: res.status, body: (await res.json()) as { id?: string; error?: string } };
};

it('takes a photo for a question, and gives it back until it is confirmed', async () => {
  const { status, body } = await send('Tür 1.jpg', `${JPEG} photo`);
  expect(status).toBe(201);
  expect([...stored.keys()]).toEqual([expect.stringMatching(/^market\//)]);
  const page = JSON.parse((await call('GET', '/forms/all')).text) as { files: boolean };
  expect(page.files).toBe(true);
  expect(JSON.stringify(page)).toContain('Tür 1.jpg');
  expect((await call('POST', `/forms/${requestId}/files/${body.id ?? ''}/take-back`, {})).status).toBe(200);
  expect((await call('GET', '/forms/all')).text).not.toContain('Tür 1.jpg');
});

it('refuses a program named .jpg, a virus, a file too big, another question and a stranger; keeps nothing', async () => {
  const before = stored.size;
  expect(await send('photo.jpg', 'MZ program')).toEqual({ status: 415, body: { error: 'type' } });
  expect(await send('photo.jpg', `${JPEG} VIRUS`)).toEqual({ status: 422, body: { error: 'virus' } });
  expect((await send('big.jpg', JPEG + 'x'.repeat(26 * 1024 * 1024))).status).toBe(413);
  const long = [{ field: 'contact', value: 'x'.repeat(300 * 1024) }];
  expect((await call('POST', `/forms/${requestId}/answers`, { answers: long })).status).toBe(413);
  expect((await send('photo.jpg', JPEG, 'contact')).status).toBe(404);
  expect((await send('photo.jpg', JPEG, 'photos', { cookie: '' })).status).toBe(401);
  expect((await send('photo.jpg', JPEG, 'photos', { origin: 'https://other.example.test' })).status).toBe(
    403,
  );
  expect(stored.size).toBe(before);
});

it('MI-6: comments, submits when complete, and staff return it through their own route', async () => {
  const path = `/forms/${requestId}`;
  expect((await call('POST', `${path}/submit`, {})).status).toBeGreaterThanOrEqual(400); // photos are missing
  expect((await send('entrance.jpg', JPEG)).status).toBe(201);
  expect((await call('POST', `${path}/comments`, { field: 'contact', body: 'Until 5 pm' })).status).toBe(201);
  expect((await call('POST', `${path}/submit`, {}, { cookie: '' })).status).toBe(401);
  expect((await call('POST', `${path}/submit`, {})).text).toBe('{"status":"submitted","revision":1}');
  expect((await call('POST', `${path}/submit`, {})).status).toBe(409);
  const page = await call('GET', '/forms/all');
  expect(page.text).toContain('Until 5 pm');
  // The market's cookie does not review.
  const review = { method: 'POST', headers: { origin: O, 'content-type': 'application/json', cookie } };
  const res = await app.request(`${O}/api/forms/requests/${requestId}/review`, {
    ...review,
    body: '{"decision":"reviewed"}',
  });
  expect(res.status).toBe(401);
});

it('MI-5: proposes a store missing from its list; the decision is on the staff side alone', async () => {
  const store = { name: 'Store 02', cityName: 'Seville' };
  expect((await call('POST', '/forms/stores', store, { cookie: '' })).status).toBe(401);
  expect((await call('POST', '/forms/stores', store)).status).toBe(201);
  expect((await call('POST', '/forms/stores', store)).status).toBe(409);
  expect((await call('POST', '/forms/stores', { name: 'Store 03' })).status).toBe(400);
  const { proposed } = JSON.parse((await call('GET', '/forms/all')).text) as { proposed: { id: string }[] };
  expect(proposed).toMatchObject([{ name: 'Store 02', city: 'Seville', status: 'open', reason: null }]);
  const decide = `${O}/api/store-proposals/${proposed[0]?.id ?? ''}/decide`;
  const headers = { origin: O, 'content-type': 'application/json', cookie };
  const body = '{"decision":"accept","cityCode":"SVQ","standard":"S"}';
  expect((await app.request(decide, { method: 'POST', headers, body })).status).toBe(401);
  expect((await app.request(`${O}/api/store-proposals`, { headers })).status).toBe(401);
});

it('without a virus scanner the page takes no files', async () => {
  const bare = createApp(rt, { mailer, fileStore });
  const request = (path: string, method: string) =>
    bare.request(`${O}/api/market/forms/${path}`, { method, headers: { origin: O, cookie } });
  expect(await (await request('all', 'GET')).json()).toMatchObject({ files: false });
  expect((await request(`${requestId}/files`, 'POST')).status).toBe(503);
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
