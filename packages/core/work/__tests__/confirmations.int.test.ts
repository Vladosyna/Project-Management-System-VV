// Issue 295: the Proposals page lists every record that waits for a person, per kind, client and store; a kind
// shows only to roles that may confirm it. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { archiveRecord, confirmRecord, proposeRecord } from '../../commercial/index.ts';
import { openConfirmations } from '../queries/confirmations.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const rnd = aStaffActor({ roles: ['rnd'] });
let w: WorkWorld;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(
    pm,
    archiveRecord.permission,
    proposeRecord.permission,
    confirmRecord.permission,
    openConfirmations.permission,
  );
  w.t.grant(rnd, openConfirmations.permission);
  for (const reference of ['PO-1', 'PO-2']) {
    await w.t.kernel.execute(
      proposeRecord,
      agent,
      { siteId: w.siteId, kind: 'client_po', reference, recordDate: '2026-11-20', sourceRef: 'Message 0001' },
      'test',
    );
  }
});

afterAll(async () => {
  await w.close();
});

describe('work.confirmation.list', () => {
  it('lists each unconfirmed commercial record with its store for a role that confirms them', async () => {
    const rows = await w.t.kernel.read(openConfirmations, pm, {});
    const commercial = rows.filter((r) => r.kind === 'commercial');
    expect(commercial.map((r) => [r.clientId, r.siteId, r.label]).sort()).toEqual([
      [w.clientId, w.siteId, 'client_po PO-1 2026-11-20'],
      [w.clientId, w.siteId, 'client_po PO-2 2026-11-20'],
    ]);
  });

  it('leaves out kinds the role may not confirm', async () => {
    const rows = await w.t.kernel.read(openConfirmations, rnd, {});
    expect(rows.some((r) => r.kind === 'commercial')).toBe(false);
  });

  it('a confirmed record moves to the decided ones, with who and when; not for a role that may not confirm', async () => {
    const record = (await w.t.kernel.read(openConfirmations, pm, {})).find((r) => r.label.includes('PO-2'));
    await w.t.kernel.execute(confirmRecord, pm, { recordId: record?.id }, 'test');
    const open = await w.t.kernel.read(openConfirmations, pm, {});
    expect(open.some((r) => r.id === record?.id)).toBe(false);
    const decided = await w.t.kernel.read(openConfirmations, pm, { state: 'decided' });
    expect(decided).toMatchObject([
      { ...record, decided: { decision: 'confirmed', by: pm.id, reason: null } },
    ]);
    expect(await w.t.kernel.read(openConfirmations, rnd, { state: 'decided' })).toEqual([]);
  });

  it('a refused record leaves the list and shows as rejected with its reason; an archived confirmed one does not', async () => {
    const make = (reference: string) =>
      w.t.kernel.execute(
        proposeRecord,
        agent,
        {
          ...{ siteId: w.siteId, kind: 'client_po', reference },
          ...{ recordDate: '2026-11-20', sourceRef: 'Message 0001' },
        },
        'test',
      );
    const [wrong, right] = [await make('PO-8'), await make('PO-9')];
    await w.t.kernel.execute(confirmRecord, pm, { recordId: right.id }, 'test');
    for (const [recordId, reason] of [
      [wrong.id, 'Not our PO'],
      [right.id, 'Replaced'],
    ] as const)
      await w.t.kernel.execute(archiveRecord, pm, { recordId, reason }, 'test');
    const open = await w.t.kernel.read(openConfirmations, pm, {});
    expect(open.some((r) => r.id === wrong.id)).toBe(false);
    const decided = await w.t.kernel.read(openConfirmations, pm, { state: 'decided' });
    expect(decided.filter((r) => r.id === wrong.id).map((r) => r.decided)).toMatchObject([
      { decision: 'rejected', by: pm.id, reason: 'Not our PO' },
    ]);
    expect(decided.filter((r) => r.id === right.id).map((r) => r.decided?.decision)).toEqual(['confirmed']);
  });
});
