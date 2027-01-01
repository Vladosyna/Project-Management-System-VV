// 03-engineering-rules §7: what a person from outside tries on the market's page and in the installer's cabinet — other
// people's ids on every route, guessed, reused and forged sign-ins, hostile files and texts. Anonymised data only.
import { randomBytes, randomUUID } from 'node:crypto';
import { URI, type TOTP } from 'otpauth';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createMarketLink, createTemplate, openRequest, revokeMarketLink } from '@ocs/core/forms';
import { endAccess, invitePartnerUser } from '@ocs/core/identity';
import { createJob } from '@ocs/core/installers';
import { createClient, createPartner, createSite } from '@ocs/core/org';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
const director = aStaffActor({ roles: ['director'] });
const sent: { to: string; code: string }[] = [];
const kept = new Map<string, Uint8Array>();
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
/** Markets: A in Spain (the attacker's own), A in Portugal, B in Spain. */
const markets: { linkId: string; token: string; requestId: string; store: string }[] = [];
const jobs: string[] = [];
let partnerCookie = '';
let marketCookie = '';
let address = 0;

interface Sent {
  cookie?: string;
  headers?: Record<string, string>;
}
const call = async (
  method: string,
  path: string,
  body?: unknown,
  { cookie = '', headers = {} }: Sent = {},
) => {
  const res = await app.request(`${O}${path}`, {
    method,
    // A new address each time, so that the limit per address never hides another answer.
    headers: {
      origin: O,
      'x-real-ip': `192.0.2.${String((address += 1) % 250)}`,
      cookie,
      ...(body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  return { status: res.status, text: await res.text(), cookies: res.headers.getSetCookie() };
};
const market = (method: string, path: string, body?: unknown, cookie = marketCookie) =>
  call(method, `/api/market${path}`, body, { cookie });
const ask = async (email: string, token = markets[0]?.token) =>
  (await market('POST', '/code', { token, name: 'Person 01', email }, '')).status;
const codeFor = (email: string) => sent.findLast((s) => s.to === email)?.code ?? '';
const enter = async (email: string, code: string, token = markets[0]?.token) => {
  const res = await market('POST', '/session', { token, email, code }, '');
  return { status: res.status, cookie: res.cookies[0]?.split(';')[0] ?? '' };
};
const upload = (name: string, data: string, field = 'photos') => {
  const form = new FormData();
  form.set('file', new File([Buffer.from(data, 'latin1')], name, { type: 'image/jpeg' }));
  form.set('field', field);
  return form;
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  const auth = { secret: randomBytes(32).toString('hex'), baseURL: O };
  rt = createRuntime({ databaseUrl: testDb.url, auth, marketAccess: true, partnerAccess: true });
  app = createApp(rt, {
    mailer: {
      sendLink: () => Promise.resolve(true),
      sendCode: (to, code) => Promise.resolve(sent.push({ to, code }) > 0),
    },
    fileStore: {
      put: (key, data) => Promise.resolve(void kept.set(key, data)),
      get: () => Promise.reject(new Error('nobody from outside reads a file back')),
      discard: (key) => Promise.resolve(void kept.delete(key)),
    },
    fileScanner: { isClean: () => Promise.resolve(true) },
    clientIpHeader: 'X-Real-IP',
  });
  const field = {
    ...{ key: 'contact', section: 'A1', labelEn: 'Contact', labelZh: '联系人', type: 'text' },
    ...{ requirement: 'required', answeredBy: 'market' },
  };
  const fields = [
    field,
    { ...field, key: 'photos', type: 'attachment_slot' },
    { ...field, key: 'internal', labelEn: 'Internal question', answeredBy: 'vionvision' },
  ];
  const run = rt.kernel.execute.bind(rt.kernel);
  const { id: templateId } = await run(
    createTemplate,
    director,
    { name: 'Input', version: 1, fields },
    'test',
  );
  const clients = [
    (await run(createClient, director, { shortCode: 'CLIENTA', name: 'Client A' }, 'test')).id,
    (await run(createClient, director, { shortCode: 'CLIENTB', name: 'Client B' }, 'test')).id,
  ];
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  for (const [client, countryCode, store] of [
    [0, 'ES', 'Own store'],
    [0, 'PT', 'Other country store'],
    [1, 'ES', 'Other client store'],
  ] as const) {
    const clientId = clients[client] ?? '';
    const place = { clientId, countryCode, cityCode: 'CTY', cityName: 'City', standard: 'S', name: store };
    const { id: siteId } = await run(createSite, director, place, 'test');
    const { id: requestId } = await run(openRequest, director, { siteId, templateId }, 'test');
    const link = { clientId, countryCode, lastDay, emailDomains: ['example.test'] };
    const made = await run(createMarketLink, director, link, 'test');
    markets.push({ linkId: made.id, token: made.token, requestId, store });
    const company = { realName: `Installer Company ${store}`, countryCode: 'ES' };
    const { id: partnerId } = await run(createPartner, director, company, 'test');
    const job = { siteId, partnerId, scope: 'full', sensorCount: 1 };
    jobs.push((await run(createJob, director, job, 'test')).id);
    if (jobs.length > 1) continue;
    const person = { partnerId, email: 'installer@example.test' };
    const { token } = await run(invitePartnerUser, director, person, 'test');
    await joinInstaller(token);
  }
  await runAsOwner(testDb.url, `UPDATE installer_job SET status = 'approved'`);
  await ask('person01@example.test');
  marketCookie = (await enter('person01@example.test', codeFor('person01@example.test'))).cookie;
}, 60_000);

async function joinInstaller(token: string) {
  const jar = new Map<string, string>();
  const step = async (path: string, body: unknown) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await call('POST', path, body, { cookie });
    for (const [pair = ''] of res.cookies.map((c) => c.split(';')))
      jar.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
    return res.text;
  };
  const password = randomBytes(24).toString('hex');
  // The kind, the e-mail and the roles a person sends are not used: they come from the invitation.
  const forged = { kind: 'staff', roles: ['admin'], email: 'boss@example.test' };
  await step('/api/invitations/accept', { token, name: 'Person 02', password, ...forged });
  const { totpURI } = JSON.parse(await step('/api/auth/two-factor/enable', { password })) as {
    totpURI: string;
  };
  const totp = URI.parse(totpURI) as TOTP;
  await step('/api/auth/two-factor/verify-totp', { code: totp.generate() });
  partnerCookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
}

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

it("no id of another country or client opens anything on the market's page", async () => {
  const page = await market('GET', '/forms/all');
  expect(page.status).toBe(200);
  expect(page.text).toContain('Own store');
  expect(page.text).not.toMatch(/Other country|Other client|Client B|Installer Company|Internal question/);
  const answers = [{ field: 'contact', value: 'taken over' }];
  for (const { requestId } of markets.slice(1)) {
    const at = `/forms/${requestId}`;
    const tries = [
      await market('POST', `${at}/answers`, { answers }),
      await market('POST', `${at}/submit`, {}),
      await market('POST', `${at}/comments`, { field: 'contact', text: 'taken over', body: 'taken over' }),
      await market('POST', `${at}/files`, upload('a.jpg', '\u00ff\u00d8\u00ff\u00e0')),
      await market('POST', `${at}/files/${randomUUID()}/take-back`, {}),
    ];
    for (const t of tries) expect([400, 404]).toContain(t.status);
    expect(tries[0]?.status).toBe(404);
    // The id in the path counts, never one in the body.
    const own = `/forms/${markets[0]?.requestId ?? ''}/answers`;
    expect((await market('POST', own, { answers, requestId })).status).toBe(200);
  }
  expect(kept.size).toBe(0);
  const answer = [{ field: 'internal', value: 'x' }];
  const own = `/forms/${markets[0]?.requestId ?? ''}/answers`;
  expect((await market('POST', own, { answers: answer })).status).toBe(400);
  const elsewhere = { name: 'New store', cityName: 'City', countryCode: 'PT', clientId: randomUUID() };
  await market('POST', '/forms/stores', elsewhere);
  await runAsOwner(
    testDb.url,
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM market_store_proposal WHERE country_code <> 'ES') THEN RAISE 'moved'; END IF; END $$`,
  );
});

it('a code goes only to an address at the very domain of the link', async () => {
  const before = sent.length;
  for (const email of [
    'a@sub.example.test',
    'a@example.test.evil.test',
    'a@evilexample.test',
    'a@evil.test@example.test',
    '"a@evil.test"@example.test',
    'a@evil.test,b@example.test',
    'a@evil.test\r\nBcc: b@example.test',
    'a@еxample.test',
    'a@example.test.',
  ])
    expect([email, await ask(email)]).not.toEqual([email, 202]);
  expect(sent.length).toBe(before);
});

it('a code is for one person, one link and one use, and stops after five guesses, also at the same moment', async () => {
  const email = 'person03@example.test';
  await ask(email);
  const code = codeFor(email);
  expect((await enter(email, code, markets[1]?.token)).status).toBe(401);
  expect((await enter('person01@example.test', code)).status).toBe(401);
  const together = await Promise.all(Array.from({ length: 6 }, () => enter(email, code)));
  expect(together.filter((r) => r.status === 201)).toHaveLength(1);
  expect((await enter(email, code)).status).toBe(401);

  await ask(email);
  const good = codeFor(email);
  const wrong = Array.from({ length: 12 }, (_, n) => String(n).padStart(6, '0')).filter((c) => c !== good);
  await Promise.all(wrong.map((c) => enter(email, c)));
  expect((await enter(email, good)).status).toBe(401);
  const more = await Promise.all(Array.from({ length: 8 }, () => ask(email)));
  expect(more.filter((s) => s === 202).length).toBeLessThanOrEqual(3);
});

it('writes need our own page; a forged or foreign session opens nothing', async () => {
  const at = `/api/market/forms/${markets[0]?.requestId ?? ''}/submit`;
  for (const origin of ['https://evil.test', 'null', `${O}.evil.test`, ''])
    expect((await call('POST', at, {}, { cookie: marketCookie, headers: { origin } })).status).toBe(403);
  const cut = `${marketCookie.slice(0, -1)}${marketCookie.endsWith('A') ? 'B' : 'A'}`;
  for (const cookie of ['', 'ocs_market=', cut, `ocs_market=${markets[0]?.token ?? ''}`, partnerCookie])
    expect((await market('GET', '/forms/all', undefined, cookie)).status).toBe(401);
  // The market's cookie is worth nothing to the rest of OCS, and an installer's only its own pages.
  for (const path of ['/api/me', '/api/portfolio', '/api/partner/jobs', '/api/v1/openapi.json/../../me'])
    expect([path, (await call('GET', path, undefined, { cookie: marketCookie })).status]).toEqual([
      path,
      401,
    ]);
  for (const path of [
    '/api/partner/../portfolio',
    '/api/partner/%2e%2e/portfolio',
    '/api/agent-tokens',
    '/api//portfolio',
  ])
    expect([403, 404]).toContain((await call('GET', path, undefined, { cookie: partnerCookie })).status);
});

it('the limit per address counts a sign-in however the path is written', async () => {
  const body = { token: markets[0]?.token, email: 'person01@example.test', code: '000000' };
  const seen: number[] = [];
  for (const path of Array.from({ length: 14 }, (_, n) => (n % 2 ? '/session' : '/%73ession')))
    seen.push(
      (await call('POST', `/api/market${path}`, body, { headers: { 'x-real-ip': '198.51.100.7' } })).status,
    );
  expect(seen.slice(-2)).not.toContain(401);
});

it('an installer reaches no job of another company, and cannot change who it is', async () => {
  const me = JSON.parse((await call('GET', '/api/me', undefined, { cookie: partnerCookie })).text) as object;
  expect(me).toMatchObject({ kind: 'partner', roles: ['partner'] });
  const as = (method: string, path: string, body?: unknown) =>
    call(method, path, body, { cookie: partnerCookie });
  const list = await as('GET', '/api/partner/jobs');
  expect(list.text).toContain('Own store');
  expect(list.text).not.toMatch(/Other|Client [AB]|Installer Company/);
  const member = { firstName: 'A', lastName: 'B', phone: '+34 600 000 001', vehicle: '0000 AAA' };
  for (const id of jobs.slice(1)) {
    const at = `/api/partner/jobs/${id}`;
    for (const part of ['points', 'store', 'crew', 'files'])
      expect((await as('GET', `${at}/${part}`)).text).not.toMatch(/Other|Client/);
    expect((await as('POST', `${at}/crew`, { members: [member] })).status).toBe(404);
    expect((await as('POST', `${at}/files`, upload('a.jpg', '\u00ff\u00d8\u00ff\u00e0'))).status).toBe(404);
    const own = `/api/partner/jobs/${jobs[0] ?? ''}/crew`;
    expect((await as('POST', own, { members: [member], jobId: id })).status).toBe(201);
  }
  expect(kept.size).toBe(0);
  for (const forged of [{ kind: 'staff' }, { archivedAt: null, kind: 'staff' }, { roles: ['admin'] }])
    await as('POST', '/api/auth/update-user', { name: 'Person 02', ...forged });
  expect(JSON.parse((await as('GET', '/api/me')).text)).toMatchObject({
    kind: 'partner',
    roles: ['partner'],
  });
});

it('a hostile file is refused and leaves nothing; a hostile name or text stays plain data', async () => {
  const at = `/forms/${markets[0]?.requestId ?? ''}`;
  for (const [name, data] of [
    ['photo.jpg', 'MZ\u0090\u0000 program'],
    ['page.html', '<script>1</script>'],
    ['picture.svg', '<svg onload="1"/>'],
    ['photo.jpg.exe', '\u00ff\u00d8\u00ff\u00e0'],
    ['jpg', '\u00ff\u00d8\u00ff\u00e0 <script>'],
    ['macro.docm', 'PK\u0003\u0004'],
  ] as const)
    expect([name, (await market('POST', `${at}/files`, upload(name, data))).status]).toEqual([
      name,
      name === 'jpg' ? 201 : 415,
    ]);
  const before = kept.size;
  const path = upload('../../../etc/passwd\u0000.jpg', '\u00ff\u00d8\u00ff\u00e0 path');
  const named = await market('POST', `${at}/files`, path);
  expect(named.status).toBe(400);
  for (const key of kept.keys()) expect(key).toMatch(/^market\/[0-9a-f-]{36}$/);
  expect(kept.size).toBe(before);
  for (const value of [
    '=HYPERLINK("https://evil.test")',
    '<img src=x onerror=1>',
    'a\u0000b',
    "'; DROP TABLE site; --",
  ])
    expect(
      (await market('POST', `${at}/answers`, { answers: [{ field: 'contact', value }] })).status,
    ).toBeLessThan(500);
  for (const body of [
    null,
    [],
    'x',
    1,
    { answers: 'x' },
    { answers: [null] },
    { answers: [{ field: '__proto__', value: {} }] },
  ])
    expect((await market('POST', `${at}/answers`, body)).status).toBe(400);
  for (const id of ['x', "' OR 1=1 --", '%00'])
    expect((await market('POST', `/forms/${encodeURIComponent(id)}/submit`, {})).status).toBe(400);
  const big = { answers: [{ field: 'contact', value: 'x'.repeat(300 * 1024) }] };
  expect((await market('POST', `${at}/answers`, big)).status).toBe(413);
});

it('closing the link or the account ends the open session at once', async () => {
  expect((await market('GET', '/forms/all')).status).toBe(200);
  const closed = { linkId: markets[0]?.linkId, reason: 'Ended' };
  await rt.kernel.execute(revokeMarketLink, director, closed, 'test');
  expect((await market('GET', '/forms/all')).status).toBe(401);
  expect(await ask('person01@example.test')).toBe(404);
  const me = JSON.parse((await call('GET', '/api/me', undefined, { cookie: partnerCookie })).text) as {
    id: string;
  };
  const ended = { userId: me.id, reason: 'Left the company' };
  await rt.kernel.execute(endAccess, aStaffActor({ roles: ['admin'] }), ended, 'test');
  expect((await call('GET', '/api/partner/jobs', undefined, { cookie: partnerCookie })).status).toBe(401);
});
