// quotations.proposal.save / quotations.proposal.read — P1 (D-43): a store's proposal (planned devices, model × count,
// and its reference). A revision becomes the next version and archives the previous one (never deleted); the read
// shows the active version with its sensors (time-standard models, CBox not counted, D-42) and the earlier ones.
// Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { saveProposal } from '../commands/save-proposal.ts';
import { siteProposal } from '../queries/site-proposal.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor();
const audited = async () => countRows(testDb.url, 'audit_event WHERE command = $1', [saveProposal.name]);
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const save = (input: unknown, actor = pm) => t.kernel.execute(saveProposal, actor, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    saveProposal.permission,
    siteProposal.permission,
  );
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = {
    clientId: a.id,
    countryCode: 'ES',
    cityCode: 'MAD',
    cityName: 'Madrid',
    name: 'Store',
    standard: 'S',
  };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, place, 'test'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('quotations.proposal.save / read — P1 (D-43)', () => {
  it('records v1, then a revision becomes v2 and archives v1; the read shows v2 with its sensors', async () => {
    await save({
      siteId,
      proposalRef: 'PROP-1',
      items: [
        { model: 'G6', count: 10 },
        { model: 'CBox', count: 1 },
      ],
    });
    const v2 = await save({
      siteId,
      proposalRef: 'PROP-1 rev B',
      items: [
        { model: 'G6', count: 10 },
        { model: 'G6S', count: 2 },
        { model: 'CBox', count: 1 },
      ],
    });
    expect(v2.version).toBe(2);
    const read = await t.kernel.read(siteProposal, pm, { siteId });
    expect(read.active).toMatchObject({ version: 2, proposalRef: 'PROP-1 rev B', sensors: 12 });
    expect(read.active?.items).toEqual([
      { model: 'G6', count: 10 },
      { model: 'G6S', count: 2 },
      { model: 'CBox', count: 1 },
    ]);
    expect(read.earlier.map((p) => [p.version, p.proposalRef])).toEqual([[1, 'PROP-1']]);
    // D-60: each version names who saved it and what changed from the version before.
    expect(read.active?.savedBy).toBe(pm.id);
    expect(read.active?.changes).toEqual([{ item: 'G6S', from: 0, to: 2 }]);
    expect(read.earlier[0]?.changes).toEqual([]);
    expect(read.catalogue).toContainEqual({ code: 'MOUNT-BRACKET-B', kind: 'accessory' });
    expect(await audited()).toBe(2);
  });

  it('a store without a proposal reads as none', async () => {
    const place = {
      clientId: (await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTB', name: 'Client B' }, 'test'))
        .id,
    };
    const { id } = await t.kernel.execute(
      createSite,
      pm,
      { ...place, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Empty', standard: 'S' },
      'test',
    );
    const none = await t.kernel.read(siteProposal, pm, { siteId: id });
    expect([none.active, none.earlier]).toEqual([null, []]);
  });

  it('refuses no devices, a zero count, a model twice, and an unknown store', async () => {
    for (const items of [
      [],
      [{ model: 'G6', count: 0 }],
      [
        { model: 'G6', count: 1 },
        { model: 'G6', count: 2 },
      ],
    ])
      await expect(save({ siteId, proposalRef: 'PROP-X', items })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(
      save({ siteId: randomUUID(), proposalRef: 'PROP-X', items: [{ model: 'G6', count: 1 }] }),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it('refuses an actor without the permission and records nothing', async () => {
    const before = await audited();
    await expect(
      save({ siteId, proposalRef: 'PROP-X', items: [{ model: 'G6', count: 1 }] }, other),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(t.kernel.read(siteProposal, other, { siteId })).rejects.toBeInstanceOf(Forbidden);
    expect(await audited()).toBe(before);
  });
});
