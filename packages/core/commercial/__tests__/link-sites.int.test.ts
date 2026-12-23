// commercial.record.linkSites / unlinkSite — P3 (D-44 (3), D-45 (1)): a client PO or client invoice may cover a batch of
// stores of the same client and country. A person links further stores (an AI agent proposes it, see work/__tests__/link-proposal)
// and takes one off with a reason (the link is archived, never deleted). Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  RuleViolation,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { archiveRecord } from '../commands/archive-record.ts';
import { linkSites } from '../commands/link-sites.ts';
import { proposeRecord } from '../commands/propose-record.ts';
import { unlinkSite } from '../commands/unlink-site.ts';
import { siteCommercial } from '../queries/site-commercial.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let testDb: TestDatabase;
let t: TestKernel;
const ids: Record<string, string> = {};
let po: string;
let dpia: string;
const links = async (recordId: string) =>
  countRows(testDb.url, 'commercial_record_site_link WHERE record_id = $1 AND archived_at IS NULL', [
    recordId,
  ]);
const link = (recordId: string, siteIds: string[], actor = pm) =>
  t.kernel.execute(linkSites, actor, { recordId, siteIds }, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    proposeRecord.permission,
    archiveRecord.permission,
  );
  t.grant(pm, linkSites.permission, unlinkSite.permission, siteCommercial.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const b = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTB', name: 'Client B' }, 'test');
  const es = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
  for (const [name, clientId, place] of [
    ['es1', a.id, es],
    ['es2', a.id, es],
    ['es3', a.id, es],
    ['pt1', a.id, { ...es, countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon' }],
    ['otherClient', b.id, es],
  ] as const)
    ids[name] = (await t.kernel.execute(createSite, pm, { ...place, clientId, name }, 'test')).id;
  const rec = (kind: string, reference?: string, status = 'received') =>
    t.kernel.execute(
      proposeRecord,
      pm,
      { siteId: ids.es1, kind, status, recordDate: '2026-11-20', ...(reference ? { reference } : {}) },
      'test',
    );
  ({ id: po } = await rec('client_po', 'PO-BATCH-1'));
  ({ id: dpia } = await rec('dpia', undefined, 'approved'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('commercial.record.linkSites / unlinkSite — P3 (D-44, D-45)', () => {
  it('links further stores of the same client and country to a batch PO', async () => {
    expect(await link(po, [ids.es2 ?? '', ids.es3 ?? ''])).toEqual({ linked: 2 });
    expect(await links(po)).toBe(2);
  });

  it('the Commercial tab shows the part and the linked stores; a linked store shows the batch PO and its store', async () => {
    const home = await t.kernel.read(siteCommercial, pm, { siteId: ids.es1 ?? '' });
    const batch = home.find((r) => r.id === po);
    expect(batch?.part).toBe('all');
    expect(batch?.linkedFrom).toBeNull();
    expect(batch?.linkedSites.map((l) => l.siteId).sort()).toEqual([ids.es2, ids.es3].sort());
    expect(batch?.linkedSites.every((l) => /^CLIENTA-ES-MAD-\d{3}$/.test(l.projectId))).toBe(true);
    expect(batch?.linkedSites.map((l) => l.name).sort()).toEqual(['es2', 'es3']);
    const other = await t.kernel.read(siteCommercial, pm, { siteId: ids.es2 ?? '' });
    expect(other.map((r) => r.id)).toEqual([po]);
    expect(other[0]?.linkedFrom?.siteId).toBe(ids.es1);
    expect(other[0]?.linkedFrom?.name).toBe('es1');
    expect(other[0]?.linkedSites).toEqual([]);
  });

  it('refuses a store already linked, the record’s own store, another country or client, and a DPIA', async () => {
    await expect(link(po, [ids.es2 ?? ''])).rejects.toBeInstanceOf(Conflict);
    for (const s of [ids.es1, ids.pt1, ids.otherClient])
      await expect(link(po, [s ?? ''])).rejects.toBeInstanceOf(RuleViolation);
    await expect(link(dpia, [ids.es2 ?? ''])).rejects.toBeInstanceOf(RuleViolation);
    expect(await links(po)).toBe(2);
  });

  it('an AI agent may not link; an unknown or archived record is not found', async () => {
    await expect(link(po, [ids.es2 ?? ''], agent)).rejects.toBeInstanceOf(Forbidden);
    await expect(link(randomUUID(), [ids.es2 ?? ''])).rejects.toBeInstanceOf(NotFound);
    const old = await t.kernel.execute(
      proposeRecord,
      pm,
      {
        siteId: ids.es1,
        kind: 'client_invoice',
        reference: 'INV-OLD',
        status: 'issued',
        recordDate: '2026-11-20',
      },
      'test',
    );
    await t.kernel.execute(archiveRecord, pm, { recordId: old.id, reason: 'Entered twice' }, 'test');
    await expect(link(old.id, [ids.es2 ?? ''])).rejects.toBeInstanceOf(NotFound);
  });

  it('takes a store off with a reason; the link is archived; a second time is not found', async () => {
    const off = { recordId: po, siteId: ids.es3, reason: 'Store moved to its own PO' };
    // A person only, as linking (review of #196): an AI agent is refused and nothing changes.
    await expect(t.kernel.execute(unlinkSite, agent, off, 'test')).rejects.toBeInstanceOf(Forbidden);
    await t.kernel.execute(unlinkSite, pm, off, 'test');
    expect(await links(po)).toBe(1);
    expect(await countRows(testDb.url, 'commercial_record_site_link WHERE record_id = $1', [po])).toBe(2);
    await expect(t.kernel.execute(unlinkSite, pm, off, 'test')).rejects.toBeInstanceOf(NotFound);
  });

  it('a PO or invoice records its part of the work (D-45 (2)); a DPIA has none', async () => {
    const hw = {
      siteId: ids.es2,
      kind: 'client_po',
      reference: 'PO-HW-1',
      status: 'received',
      recordDate: '2026-11-20',
    };
    await t.kernel.execute(proposeRecord, pm, { ...hw, part: 'hardware' }, 'test');
    expect(
      await countRows(testDb.url, "commercial_record WHERE reference = 'PO-HW-1' AND part = 'hardware'"),
    ).toBe(1);
    await expect(
      t.kernel.execute(
        proposeRecord,
        pm,
        { siteId: ids.es2, kind: 'dpia', status: 'approved', recordDate: '2026-11-20', part: 'installation' },
        'test',
      ),
    ).rejects.toBeInstanceOf(ValidationFailed);
  });
});
