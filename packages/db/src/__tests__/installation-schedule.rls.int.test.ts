import { randomUUID } from 'node:crypto';
import { expect, inject, it } from 'vitest';
import { createTestDatabase } from '@ocs/testing';
import {
  client,
  createDatabase,
  inActorTransaction,
  installationSchedule,
  siteInstallationPoint,
  siteProposal,
  migrateUp,
  site,
  type DbActor,
} from '../index.ts';

it('keeps schedule details internal, including the installer and source', async () => {
  const testDb = await createTestDatabase(inject('postgresUrl'));
  const db = createDatabase(testDb.url);
  const clientId = randomUUID();
  const siteId = randomUUID();
  const proposalId = randomUUID();
  const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [], roles: ['director'] };
  const customer: DbActor = { id: randomUUID(), kind: 'client', clientIds: [clientId] };
  const partner: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [clientId] };
  const point = (pointNo: number) => ({
    id: randomUUID(),
    siteId,
    clientId,
    revision: randomUUID(),
    proposalId,
    pointNo,
    createdBy: staff.id,
    model: 'G6S',
  });
  try {
    await migrateUp(db.pool);
    await inActorTransaction(db.db, staff, async (tx) => {
      await tx.insert(client).values({ id: clientId, shortCode: 'CLIENTA', name: 'Client A' });
      await tx.insert(site).values({
        id: siteId,
        clientId,
        projectId: 'CLIENTA-GB-LON-001',
        countryCode: 'GB',
        cityCode: 'LON',
        cityName: 'London',
        runningNo: 1,
        name: 'Site A',
        standard: 'S',
      });
      await tx.insert(siteProposal).values({
        id: proposalId,
        siteId,
        clientId,
        version: 1,
        items: [{ code: 'G6S-W', count: 1 }],
        proposalRef: 'TEST-PROPOSAL',
        createdBy: staff.id,
      });
      await tx.insert(siteInstallationPoint).values(point(1));
      await tx.insert(installationSchedule).values({
        siteId,
        clientId,
        revision: randomUUID(),
        status: 'unscheduled',
        installer: 'Partner A',
        source: 'Internal source',
      });
    });
    const read = (actor: DbActor) =>
      inActorTransaction(db.db, actor, (tx) => tx.select().from(installationSchedule));
    expect(await read(staff)).toHaveLength(1);
    expect(await read(customer)).toEqual([]);
    expect(await read(partner)).toEqual([]);
    const readPoints = (actor: DbActor) =>
      inActorTransaction(db.db, actor, (tx) => tx.select().from(siteInstallationPoint));
    expect(await readPoints(staff)).toHaveLength(1);
    for (const actor of [customer, { ...customer, clientIds: [randomUUID()] }, partner])
      expect(await readPoints(actor)).toEqual([]);
    await expect(
      inActorTransaction(db.db, customer, (tx) => tx.insert(siteInstallationPoint).values(point(2))),
    ).rejects.toThrow();
  } finally {
    await db.close();
    await testDb.drop();
  }
});
