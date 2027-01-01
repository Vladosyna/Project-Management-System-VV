// partner_user and app.partner_jobs() (0080, D-83): an installer sees the jobs of its own company only, and no table.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  client,
  clientNetwork,
  createDatabase,
  inActorTransaction,
  installerCrew,
  installerPage,
  installerReading,
  installerJob,
  migrateUp,
  networkEndpoint,
  partner,
  partnerUser,
  site,
  siteInstallationPoint,
  siteProposal,
  sql,
  storedFile,
  type Database,
  type DbActor,
} from '../index.ts';

const [clientId, siteId, mine, other] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const installer: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [] };
const stranger: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [] };
let testDb: TestDatabase;
let database: Database;
const as = <T>(actor: DbActor, read: Parameters<typeof inActorTransaction<T>>[2]) =>
  inActorTransaction(database.db, actor, read);
const jobs = (actor: DbActor) =>
  as(actor, async (tx) =>
    (
      await tx.execute<{ sow_version: string }>(sql`SELECT * FROM app.partner_jobs() ORDER BY sow_version`)
    ).rows.map((j) => j.sow_version),
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person 01', 'person01@example.test', 'partner')`,
    [installer.id],
  );
  const job = (sowVersion: string, over: object) => ({
    ...{ id: randomUUID(), clientId, siteId, partnerId: mine, scope: 'full' as const, sensorCount: 2 },
    ...{ createdBy: staff.id, sowVersion, ...over },
  });
  await as(staff, async (tx) => {
    await tx.insert(client).values({ id: clientId, shortCode: 'CLIENTA', name: 'Client A' });
    await tx.insert(partner).values([
      { id: mine, realName: 'Installer Company 01', countryCode: 'ES' },
      { id: other, realName: 'Installer Company 02', countryCode: 'ES' },
    ]);
    await tx.insert(partnerUser).values({ userId: installer.id, partnerId: mine });
    await tx.insert(site).values({
      ...{ id: siteId, clientId, projectId: 'CLIENTA-ES-MAD-001', name: 'Site 001', countryCode: 'ES' },
      ...{ cityCode: 'MAD', cityName: 'Madrid', runningNo: 1, standard: 'S' as const },
    });
    await tx
      .insert(installerJob)
      .values([
        job('own-approved', { status: 'approved' }),
        job('own-sent', { status: 'quoting', sowSentOn: '2027-01-10' }),
        job('own-not-told', { status: 'planned' }),
        job('own-archived', { status: 'approved', archivedAt: new Date() }),
        job('of-another', { status: 'approved', partnerId: other }),
      ]);
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('an installer sees the jobs of its company it was told about; an unknown account and staff get none here', async () => {
  expect(await jobs(installer)).toEqual(['own-approved', 'own-sent']);
  expect(await jobs(stranger)).toEqual([]);
  expect(await jobs({ ...installer, kind: 'client' })).toEqual([]);
  expect(await jobs(staff)).toEqual([]);
});

it('every table behind it stays closed to the installer, for reading and writing', async () => {
  for (const table of [partnerUser, partner, installerJob, site, client])
    expect(await as(installer, (tx) => tx.select().from(table))).toEqual([]);
  await expect(
    as(installer, (tx) => tx.insert(partnerUser).values({ userId: randomUUID(), partnerId: other })),
  ).rejects.toThrow();
});

it('an installer adds a reading at a point of its own job only, and cannot settle or change one (0081)', async () => {
  const proposalId = randomUUID();
  const point = { id: randomUUID(), siteId, clientId, proposalId, revision: randomUUID(), pointNo: 1 };
  const [own, foreign] = await as(staff, async (tx) => {
    const { rows } = await tx.execute<{ id: string }>(
      sql`SELECT id FROM installer_job WHERE sow_version IN ('own-approved', 'of-another') ORDER BY sow_version DESC`,
    );
    const proposal = {
      id: proposalId,
      siteId,
      clientId,
      version: 1,
      items: [{ code: 'G6S-W', count: 1 }],
      proposalRef: 'P-1',
      createdBy: staff.id,
    };
    await tx.insert(siteProposal).values(proposal);
    await tx.insert(siteInstallationPoint).values({ ...point, model: 'MODEL-A', createdBy: staff.id });
    return rows.map((r) => r.id);
  });
  const reading = (over: object) => ({
    ...{ id: randomUUID(), jobId: own ?? '', pointId: point.id, siteId, clientId, code: 'CODE-1' },
    ...{ createdBy: installer.id, ...over },
  });
  const add = (actor: DbActor, over: object = {}) =>
    as(actor, (tx) => tx.insert(installerReading).values(reading(over)));
  await add(installer);
  await expect(add(installer, { jobId: foreign })).rejects.toThrow();
  await expect(add(installer, { createdBy: staff.id })).rejects.toThrow();
  const settled = { outcome: 'confirmed', settledBy: installer.id, settledAt: new Date() };
  await expect(add(installer, settled)).rejects.toThrow();
  await expect(add(stranger, { createdBy: stranger.id })).rejects.toThrow();
  const count = async (actor: DbActor) =>
    (await as(actor, (tx) => tx.select().from(installerReading))).map((r) => r.outcome);
  await as(installer, (tx) => tx.update(installerReading).set({ outcome: 'confirmed' }));
  expect([await count(installer), await count(stranger), await count(staff)]).toEqual([[null], [], [null]]);
});

it('an installer names a crew for its own job only and cannot confirm it; another company sees none (0082)', async () => {
  const { rows } = await as(staff, (tx) =>
    tx.execute<{ id: string }>(
      sql`SELECT id FROM installer_job WHERE sow_version IN ('own-approved', 'of-another') ORDER BY sow_version DESC`,
    ),
  );
  const [own = '', foreign = ''] = rows.map((r) => r.id);
  const members = [{ firstName: 'Person', lastName: '01', phone: '+34600000001', vehicle: null }];
  const add = (jobId: string, over: object = {}) => {
    const crew = { id: randomUUID(), jobId, clientId, members, createdBy: installer.id, ...over };
    return as(installer, (tx) => tx.insert(installerCrew).values(crew));
  };
  await add(own);
  await expect(add(foreign)).rejects.toThrow();
  const settled = { outcome: 'confirmed', settledBy: installer.id, settledAt: new Date() };
  await expect(add(own, settled)).rejects.toThrow();
  await as(installer, (tx) => tx.update(installerCrew).set({ outcome: 'confirmed' }));
  const seen = async (actor: DbActor) =>
    (await as(actor, (tx) => tx.select().from(installerCrew))).map((c) => c.outcome);
  expect([await seen(installer), await seen(stranger), await seen(staff)]).toEqual([[null], [], [null]]);
});

it('an installer sends a file for its own job, sees no file of staff and cannot confirm one (0083)', async () => {
  const { rows } = await as(staff, (tx) =>
    tx.execute<{ id: string }>(
      sql`SELECT id FROM installer_job WHERE sow_version IN ('own-approved', 'of-another') ORDER BY sow_version DESC`,
    ),
  );
  const [own = '', foreign = ''] = rows.map((r) => r.id);
  const file = (ownerId: string, over: object = {}) => ({
    ...{ id: randomUUID(), clientId, siteId, ownerType: 'installer_job' as const, ownerId, sopFolder: '06' },
    ...{
      objectKey: randomUUID(),
      sha256: 'a'.repeat(64),
      sizeBytes: 1,
      mimeType: 'image/jpeg',
      originalName: 'photo.jpg',
    },
    ...{ uploadedBy: installer.id, uploadedVia: 'partner' as const, ...over },
  });
  const add = (actor: DbActor, row: ReturnType<typeof file>) =>
    as(actor, (tx) => tx.insert(storedFile).values(row));
  const sent = file(own);
  await add(installer, sent);
  await add(staff, file(own, { uploadedBy: staff.id, uploadedVia: 'web', originalName: 'internal.pdf' }));
  await expect(add(installer, file(foreign))).rejects.toThrow();
  const confirmed = { confirmedBy: installer.id, confirmedAt: new Date() };
  await expect(add(installer, file(own, confirmed))).rejects.toThrow();
  await expect(as(installer, (tx) => tx.update(storedFile).set(confirmed))).rejects.toThrow();
  const seen = async (actor: DbActor) =>
    (await as(actor, (tx) => tx.select().from(storedFile))).map((f) => f.originalName).sort();
  expect(await seen(installer)).toEqual(['photo.jpg']);
  expect(await seen(stranger)).toEqual([]);
  expect(await seen(staff)).toEqual(['internal.pdf', 'photo.jpg']);
});

it('an installer sees the page of the store of its own open job once it is shown, and the firewall lines with it (0097)', async () => {
  const { rows } = await as(staff, (tx) =>
    tx.execute<{ id: string }>(
      sql`SELECT id FROM installer_job WHERE sow_version IN ('own-approved', 'own-not-told', 'of-another') ORDER BY sow_version`,
    ),
  );
  const [foreign = '', own = '', notTold = ''] = rows.map((r) => r.id);
  const seen = (actor: DbActor, job: string) =>
    as(actor, async (tx) => {
      const page = await tx.execute<{ content: object }>(
        sql`SELECT content FROM app.partner_store_page(${job})`,
      );
      const lines = await tx.execute<{ ip: string }>(sql`SELECT * FROM app.partner_firewall(${job})`);
      return [page.rows.length, lines.rows.map((l) => l.ip)];
    });
  const content = {
    devices: [],
    facts: [{ key: 'street', label: 'Street', answer: 'Example 1' }],
    readiness: [],
  };
  const page = { id: randomUUID(), clientId, siteId, content, createdBy: staff.id };
  const list = { platform: 'store' as const, region: 'Europe' };
  await as(staff, async (tx) => {
    const line = { id: randomUUID(), ...list, purpose: 'data' as const, hosts: ['data.example.test'] };
    await tx
      .insert(networkEndpoint)
      .values({ ...line, ip: '192.0.2.10', ports: [443], note: 'Internal note', recordedBy: staff.id });
    await tx
      .insert(clientNetwork)
      .values({ id: randomUUID(), clientId, countryCode: 'ES', ...list, setBy: staff.id });
  });
  // No page shown: nothing, the addresses neither.
  expect(await seen(installer, own)).toEqual([0, []]);
  await expect(as(installer, (tx) => tx.insert(installerPage).values(page))).rejects.toThrow();
  await as(staff, (tx) => tx.insert(installerPage).values(page));
  expect(await seen(installer, own)).toEqual([1, ['192.0.2.10']]);
  for (const [actor, job] of [
    [installer, foreign],
    [installer, notTold],
    [stranger, own],
    [staff, own],
  ] as const)
    expect(await seen(actor, job)).toEqual([0, []]);
  // The tables stay closed, and a copy is never rewritten.
  for (const table of [installerPage, networkEndpoint, clientNetwork])
    expect(await as(installer, (tx) => tx.select().from(table))).toEqual([]);
  await expect(as(staff, (tx) => tx.update(installerPage).set({ content }))).rejects.toThrow();
  const status = (to: 'done' | 'approved') =>
    as(staff, (tx) => tx.execute(sql`UPDATE installer_job SET status = ${to} WHERE id = ${own}`));
  await status('done');
  expect(await seen(installer, own)).toEqual([0, []]);
  await status('approved');
  await as(staff, (tx) => tx.update(installerPage).set({ archivedAt: new Date() }));
  expect(await seen(installer, own)).toEqual([0, []]);
});

it('an ended account loses its jobs at once', async () => {
  await runAsOwner(testDb.url, `UPDATE auth."user" SET "archivedAt" = now() WHERE id = $1`, [installer.id]);
  expect(await jobs(installer)).toEqual([]);
});
