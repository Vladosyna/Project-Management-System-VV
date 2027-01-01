// PC AC1/AC3 (D-83) over HTTP against PostgreSQL: a person of an installer company joins by link, sets up a second factor and
// sees the jobs of that company, nothing else; closed by default. Anonymised data only.
import { randomBytes } from 'node:crypto';
import { URI, type TOTP } from 'otpauth';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { confirmFile } from '@ocs/core/files';
import { invitePartnerUser, resetAccess, userList } from '@ocs/core/identity';
import { createJob, partnerJobs, settleCrewList, showStorePage, siteCrews } from '@ocs/core/installers';
import { Conflict, Forbidden, ValidationFailed } from '@ocs/core/kernel';
import {
  confirmReading,
  installationPoints,
  installerReadings,
  refuseReading,
  saveInstallationPoint,
} from '@ocs/core/lifecycle';
import { createClient, createPartner, createSite } from '@ocs/core/org';
import { saveProposal } from '@ocs/core/quotations';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { aPartnerActor, aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';
import { confirmReadings } from '../confirm-readings.ts';

const O = 'http://localhost:3000';
const director = aStaffActor({ roles: ['director'] });
const password = randomBytes(24).toString('hex');
const cookies = new Map<string, string>();
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
let token = '';
const kept = new Map<string, Uint8Array>();
const points: { siteId: string; pointId: string }[] = [];
const jobIds: string[] = [];

const runtime = (partnerAccess?: boolean) =>
  createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
    ...(partnerAccess === undefined ? {} : { partnerAccess }),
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
  app = createApp(rt, {
    fileStore: {
      put: (key, data) => Promise.resolve(void kept.set(key, data)),
      get: () => Promise.reject(new Error('the installer reads no file back')),
      discard: (key) => Promise.resolve(void kept.delete(key)),
    },
    fileScanner: { isClean: (data) => Promise.resolve(!data.includes(0x56)) },
  });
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
    jobIds.push((await rt.kernel.execute(createJob, director, job, 'test')).id);
    const proposal = { siteId, proposalRef: 'P-1', items: [{ code: 'G6S-W', count: 1 }] };
    const { id: proposalId } = await rt.kernel.execute(saveProposal, director, proposal, 'test');
    const point = {
      siteId,
      proposalId,
      id: null,
      revision: null,
      pointNo: 1,
      model: 'G6S',
      location: 'Door',
    };
    const { id: pointId } = await rt.kernel.execute(saveInstallationPoint, director, point, 'test');
    points.push({ siteId, pointId });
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

it('the installer reads a camera at a point of its own job; the last reading counts and waits for the PM', async () => {
  const { jobs } = (await call('GET', '/api/partner/jobs')).json as { jobs: { id: string }[] };
  const at = `/api/partner/jobs/${jobs[0]?.id ?? ''}/points`;
  const [own, foreign] = points.map((p) => p.pointId);
  const read = (point = '', code = 'CODE-1') => call('POST', `${at}/${point}/readings`, { code });
  expect((await call('GET', at)).json).toEqual({
    points: [{ id: own, pointNo: 1, model: 'G6S', location: 'Door', zone: null, reading: null }],
  });
  expect((await read(own, 'WRONG')).status).toBe(201);
  expect((await read(own, 'CODE-2')).status).toBe(201);
  expect((await read(foreign)).status).toBe(404);
  expect((await read(own, ' ')).status).toBe(400);
  const after = await call('GET', at);
  expect(after.json).toMatchObject({
    points: [{ reading: { code: 'CODE-2', state: 'waiting', reason: null } }],
  });
  // Nothing is installed by a reading.
  const siteId = points[0]?.siteId;
  const { points: seen } = await rt.kernel.read(installationPoints, director, { siteId });
  expect(seen[0]).toMatchObject({ device: null });
});

it('the installer sees the site page of its store once a PM shows it, without the client (E12 AC2)', async () => {
  const [own = '', foreign = ''] = jobIds;
  const store = async (job: string) => (await call('GET', `/api/partner/jobs/${job}/store`)).json;
  expect(await store(own)).toEqual({ page: null });
  const pm = aStaffActor({ roles: ['pm'] });
  for (const { siteId } of points) await rt.kernel.execute(showStorePage, pm, { siteId }, 'test');
  expect(await store(own)).toEqual({
    page: {
      devices: [{ item: 'G6S-W', count: 1 }],
      ...{ facts: [], readiness: [], firewall: [] },
      shownAt: expect.any(String) as string,
    },
  });
  expect(await store(foreign)).toEqual({ page: null });
  // An installer neither shows a page nor reads the one of staff.
  const at = `/api/sites/${points[0]?.siteId ?? ''}/installer-page`;
  expect((await call('GET', at)).status).toBe(403);
  expect((await call('POST', `${at}/show`, {})).status).toBe(403);
});

it('the PM confirms the visit at once: the camera is installed; one a rule stops stays open and can be refused', async () => {
  const siteId = points[0]?.siteId ?? '';
  const pm = aStaffActor({ roles: ['pm'] });
  const open = async () => (await rt.kernel.read(installerReadings, pm, { siteId })).readings;
  const settle = async () =>
    confirmReadings(
      rt,
      pm,
      siteId,
      (await open()).map((r) => r.id),
    );
  const { jobs } = (await call('GET', '/api/partner/jobs')).json as { jobs: { id: string }[] };
  const at = `/api/partner/jobs/${jobs[0]?.id ?? ''}/points`;
  const read = (code: string) => call('POST', `${at}/${points[0]?.pointId ?? ''}/readings`, { code });
  const state = async () => (await call('GET', at)).json as { points: { reading: object }[] };

  await read('AAAA-0000-0000-00F1'); // a device ID the factory list does not know yet
  expect(await settle()).toMatchObject({
    confirmed: 0,
    refused: [{ message: expect.any(String) as string }],
  });
  const [stuck] = await open();
  const reason = 'Wrong label, read it again';
  await rt.kernel.execute(refuseReading, pm, { siteId, readingId: stuck?.id, reason }, 'test');
  expect((await state()).points[0]?.reading).toMatchObject({ state: 'refused', reason });

  await read('SN:CABINET-SN-1');
  const [good] = await open();
  const agent = { ...pm, via: 'mcp:test' };
  await expect(
    rt.kernel.execute(confirmReading, agent, { siteId, readingId: good?.id }, 'mcp'),
  ).rejects.toBeInstanceOf(Forbidden);
  expect(await settle()).toEqual({ confirmed: 1, refused: [] });
  expect(await open()).toEqual([]);
  expect((await state()).points[0]?.reading).toMatchObject({ state: 'confirmed' });
  const { points: seen } = await rt.kernel.read(installationPoints, director, { siteId });
  expect(seen[0]?.device).toMatchObject({ sn: 'CABINET-SN-1' });
  await expect(confirmReadings(rt, pm, siteId, [good?.id])).resolves.toMatchObject({ confirmed: 0 });
});

it('AC2: the installer names its crew, the PM confirms; a changed crew is confirmed anew; no name in the audit', async () => {
  const siteId = points[0]?.siteId ?? '';
  const pm = aStaffActor({ roles: ['pm'] });
  const { jobs } = (await call('GET', '/api/partner/jobs')).json as { jobs: { id: string }[] };
  const jobId = jobs[0]?.id ?? '';
  const at = `/api/partner/jobs/${jobId}/crew`;
  const person = {
    firstName: 'Crewfirst',
    lastName: 'Crewlast',
    phone: '+34 600 000 001',
    vehicle: '0000 AAA',
    passport: 'TEST 0001',
  };
  const crews = async (actor = pm) => (await rt.kernel.read(siteCrews, actor, { siteId })).crews;
  const settle = async (outcome: string, more: object = {}, actor = pm) => {
    const input = { jobId, crewId: (await crews())[0]?.id, outcome, ...more };
    return rt.kernel.execute(settleCrewList, actor, input, 'test');
  };
  expect((await call('GET', at)).json).toEqual({ crew: null });
  expect((await call('POST', at, { members: [{ ...person, phone: 'none' }] })).status).toBe(400);
  expect((await call('POST', at, { members: [{ ...person, passport: 'A\nB: C' }] })).status).toBe(400);
  expect((await call('POST', `/api/partner/jobs/${siteId}/crew`, { members: [person] })).status).toBe(404);
  expect((await call('POST', at, { members: [person] })).status).toBe(201);
  expect(await crews()).toMatchObject([
    { installer: 'Installer Company 01', state: 'waiting', members: [person] },
  ]);
  await expect(settle('refused')).rejects.toBeInstanceOf(ValidationFailed);
  await expect(settle('confirmed', {}, { ...pm, via: 'mcp:test' })).rejects.toBeInstanceOf(Forbidden);
  await settle('confirmed');
  await expect(settle('confirmed')).rejects.toBeInstanceOf(Conflict);
  expect((await call('GET', at)).json).toMatchObject({ crew: { state: 'confirmed' } });
  await call('POST', at, { members: [person, { ...person, firstName: 'Second' }] });
  await settle('refused', { reason: 'Vehicle missing' });
  expect((await call('GET', at)).json).toMatchObject({
    crew: { state: 'refused', reason: 'Vehicle missing' },
  });
  await runAsOwner(
    testDb.url,
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM audit_event a WHERE a::text LIKE '%Crewlast%' OR a::text LIKE '%TEST 0001%') THEN RAISE 'name in audit'; END IF; END $$`,
  );
});

it('AC4: photos of the visit are checked, wait for a person, and can be taken back until then', async () => {
  const siteId = points[0]?.siteId ?? '';
  const { jobs } = (await call('GET', '/api/partner/jobs')).json as { jobs: { id: string }[] };
  const at = `/api/partner/jobs/${jobs[0]?.id ?? ''}/files`;
  const send = async (name: string, data: Uint8Array<ArrayBuffer>, path = at) => {
    const body = new FormData();
    body.set('file', new File([data], name));
    const cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await app.request(`${O}${path}`, { method: 'POST', headers: { origin: O, cookie }, body });
    return { status: res.status, id: ((await res.json()) as { id?: string }).id ?? '' };
  };
  const photo = (last: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, last]);
  expect((await send('photo.jpg', new TextEncoder().encode('no photo'))).status).toBe(415);
  expect((await send('photo.jpg', new Uint8Array([...photo(1), 0x56]))).status).toBe(422); // the scanner says no
  expect((await send('photo.jpg', photo(1), `/api/partner/jobs/${siteId}/files`)).status).toBe(404);
  expect(kept.size).toBe(0); // a refused file leaves nothing in the store
  const first = await send('door.jpg', photo(1));
  expect(first.status).toBe(201);
  expect((await send('again.jpg', photo(1))).status).toBe(409);
  const second = await send('wrong.jpg', photo(2));
  const back = (id: string) => call('POST', `${at}/${id}/take-back`);
  expect((await back(second.id)).status).toBe(200);
  const list = async () =>
    ((await call('GET', at)).json as { files: { name: string; confirmed: boolean }[] }).files;
  expect(await list()).toMatchObject([{ name: 'door.jpg', confirmed: false }]);
  await rt.kernel.execute(confirmFile, director, { fileId: first.id }, 'test');
  expect(await list()).toMatchObject([{ name: 'door.jpg', confirmed: true }]);
  expect((await back(first.id)).status).toBe(409);
});

it('an admin resets the access of an installer: new password, new second factor, the same company', async () => {
  const admin = aStaffActor({ roles: ['admin'] });
  const users = await rt.kernel.read(userList, admin, {});
  expect(users).toMatchObject([{ kind: 'partner', company: 'Installer Company 01', roles: ['partner'] }]);
  const person = { userId: users[0]?.id ?? '' };
  const agent = { ...admin, via: 'mcp:test' };
  await expect(rt.kernel.execute(resetAccess, agent, person, 'mcp')).rejects.toThrow(Forbidden);
  const reset = await rt.kernel.execute(resetAccess, admin, person, 'test');
  const old = new Map(cookies);
  cookies.clear();
  const renewed = { token: reset.token, name: 'Person 01', password: randomBytes(24).toString('hex') };
  expect((await call('POST', '/api/invitations/accept', renewed)).status).toBe(201);
  // Without the second factor nothing opens; with it, the jobs of the same company.
  expect((await call('GET', '/api/partner/jobs')).status).toBe(403);
  const enabled = await call('POST', '/api/auth/two-factor/enable', { password: renewed.password });
  const totp = URI.parse((enabled.json as { totpURI: string }).totpURI) as TOTP;
  await call('POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
  expect((await call('GET', '/api/partner/jobs')).json).toMatchObject({ jobs: [{ store: 'Store 1' }] });
  const fresh = new Map(cookies);
  cookies.clear();
  old.forEach((v, k) => cookies.set(k, v));
  expect((await call('GET', '/api/partner/jobs')).status).toBe(401); // the lost session is closed
  cookies.clear();
  fresh.forEach((v, k) => cookies.set(k, v));
});

it("cannot reach the other company's job by its id: points, crew, files, readings (security review, 25 Dec)", async () => {
  const [foreignJob = '', foreignPoint = ''] = [jobIds[1], points[1]?.pointId];
  const at = `/api/partner/jobs/${foreignJob}`;
  // Reads: row-level security hides the other company's rows, so the answer is as empty as for no job at all.
  expect((await call('GET', `${at}/points`)).json).toEqual({ points: [] });
  expect((await call('GET', `${at}/crew`)).json).toEqual({ crew: null });
  expect((await call('GET', `${at}/files`)).json).toMatchObject({ files: [] });
  // Writes are refused and leave nothing.
  const member = {
    firstName: 'Crewfirst',
    lastName: 'Crewlast',
    phone: '+34 600 000 009',
    vehicle: '0000 BBB',
  };
  const writes = [
    await call('POST', `${at}/crew`, { members: [member] }),
    await call('POST', `${at}/points/${foreignPoint}/readings`, { code: 'CODE-9' }),
  ];
  for (const r of writes) expect([403, 404]).toContain(r.status);
  const pm = aStaffActor({ roles: ['pm'] });
  const theirs = await rt.kernel.read(installerReadings, pm, { siteId: points[1]?.siteId ?? '' });
  expect(JSON.stringify(theirs)).not.toMatch(/CODE-9/);
});

it('the pages and actions of staff stay closed to an installer', async () => {
  for (const path of ['/portfolio', '/partners', '/users', '/installation-costs', '/shipments', '/cases'])
    expect([path, (await call('GET', `/api${path}`)).status]).not.toEqual([path, 200]);
  const invite = { email: 'person02@example.test', roles: ['pm'] };
  expect((await call('POST', '/api/users/invitations', invite)).status).toBe(403);
});

it('a session writes from our own pages only, and no faster than a person', async () => {
  const cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const members = [{ firstName: 'A', lastName: 'B', phone: '+34 600 000 001', vehicle: '0000 AAA' }];
  const write = async (origin: string, body: unknown = { members }) => {
    const headers = { origin, cookie, 'content-type': 'text/plain' };
    const at = `${O}/api/partner/jobs/${jobIds[0] ?? ''}/crew`;
    return (await app.request(at, { method: 'POST', headers, body: JSON.stringify(body) })).status;
  };
  // Another address of our own domain is not a page of OCS either.
  for (const origin of ['https://evil.test', 'null', 'http://other.localhost:3000'])
    expect([origin, await write(origin)]).toEqual([origin, 403]);
  expect(await write(O, { members: [{ ...members[0], firstName: 'a\u0000b' }] })).toBe(400);
  expect(await write(O)).toBe(201);
  const many: number[] = [];
  for (let n = 0; n < 130; n += 1) many.push(await write(O));
  expect(many).toContain(429);
  expect((await call('GET', '/api/partner/jobs')).status).toBe(200);
});

it('is closed by default: an installer account has no right', async () => {
  const closed = runtime();
  expect(closed.partnerAccess).toBe(false);
  const installer = aPartnerActor([]);
  await expect(closed.kernel.read(partnerJobs, installer, {})).rejects.toBeInstanceOf(Forbidden);
  await closed.close();
});
