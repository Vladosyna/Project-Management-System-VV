// Issue 295: the Proposals page lists every record that waits for a person, per kind, client and store; a kind
// shows only to roles that may confirm it. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import {
  archiveRecord,
  confirmRecord,
  proposeCountry,
  proposeRecord,
  rejectCountry,
} from '../../commercial/index.ts';
import { Conflict, Forbidden } from '../../kernel/index.ts';
import { rejectShipment, proposeShipment } from '../../shipments/index.ts';
import { recordStoreFact, settleStoreFact } from '../../lifecycle/index.ts';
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
    proposeCountry.permission,
    rejectCountry.permission,
    proposeShipment.permission,
    rejectShipment.permission,
    proposeRecord.permission,
    confirmRecord.permission,
    openConfirmations.permission,
    recordStoreFact.permission,
    settleStoreFact.permission,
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

  it('says what a DPIA or LPA to confirm states: approved, pending or rejected', async () => {
    const base = { recordDate: '2026-11-20', sourceRef: 'Message 0002', status: 'rejected' };
    await w.t.kernel.execute(proposeRecord, agent, { ...base, siteId: w.siteId, kind: 'dpia' }, 'test');
    const country = { ...base, clientId: w.clientId, countryCode: 'PT', kind: 'lpa', status: 'approved' };
    await w.t.kernel.execute(proposeCountry, agent, country, 'test');
    const labels = (await w.t.kernel.read(openConfirmations, pm, {})).map((r) => r.label);
    expect(labels).toContain('dpia rejected 2026-11-20');
    expect(labels).toContain('PT lpa approved');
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

  it('a refused country LPA puts the record before it in force again; only a person refuses', async () => {
    const lpa = { clientId: w.clientId, countryCode: 'IT', kind: 'lpa', recordDate: '2026-11-20' };
    const put = (who: typeof pm, status: string) =>
      w.t.kernel.execute(proposeCountry, who, { ...lpa, status, sourceRef: 'Message 0003' }, 'test');
    const pending = await put(pm, 'pending');
    const wrong = { recordId: (await put(agent, 'approved')).id, reason: 'Another country' };
    await expect(w.t.kernel.execute(rejectCountry, agent, wrong, 'test')).rejects.toBeInstanceOf(Forbidden);
    const done = await w.t.kernel.execute(rejectCountry, pm, wrong, 'test');
    expect(done.restored).toBe(pending.id);
    const confirmed = { recordId: pending.id, reason: 'x' };
    await expect(w.t.kernel.execute(rejectCountry, pm, confirmed, 'test')).rejects.toBeInstanceOf(Conflict);
    const decided = await w.t.kernel.read(openConfirmations, pm, { state: 'decided' });
    expect(decided.find((r) => r.id === wrong.recordId)).toMatchObject({
      label: 'IT lpa approved',
      decided: { decision: 'rejected', by: pm.id, reason: 'Another country' },
    });
  });

  it('a refused shipment leaves its AWB and its devices free for the right one', async () => {
    const shipment = {
      ...{ carrier: 'DHL', awb: 'AWB-TEST-1', countryCode: 'ES', consignee: 'Store reception' },
      ...{ items: [{ siteId: w.siteId, sn: 'SN-TEST-1' }], sourceRef: 'Message 0004' },
    };
    const { id } = await w.t.kernel.execute(proposeShipment, agent, shipment, 'test');
    const refuse = { shipmentId: id, reason: 'Wrong store' };
    await expect(w.t.kernel.execute(rejectShipment, agent, refuse, 'test')).rejects.toBeInstanceOf(Forbidden);
    await w.t.kernel.execute(rejectShipment, pm, refuse, 'test');
    const again = await w.t.kernel.execute(proposeShipment, agent, shipment, 'test');
    const open = (await w.t.kernel.read(openConfirmations, pm, {})).filter((r) => r.kind === 'shipment');
    expect(open.map((r) => r.id)).toEqual([again.id]);
  });

  it('a value a source states waits until a person settles it, one line per value of the store (R49, D-85)', async () => {
    const say = (fact: string, value: string, sourceRef: string) =>
      w.t.kernel.execute(
        recordStoreFact,
        agent,
        { ...{ siteId: w.siteId, fact, value, sourceKind: 'file', sourceRef }, statedOn: '2026-01-10' },
        'test',
      );
    await say('sensor_count', '3', 'List row 2');
    await say('installation_date', '2026-01-13', 'List row 2');
    await say('installation_date', '2026-01-14', 'Message 0002');
    const facts = async (state?: 'decided', who = pm) =>
      (await w.t.kernel.read(openConfirmations, who, state ? { state } : {})).filter(
        (r) => r.kind === 'storeFact',
      );
    // The same source with the types of its sensors (D-103): still one line, now with the types.
    const typed = { fact: 'sensor_count', value: '3', sensors: [{ type: 'G6-W', count: 3 }] };
    const row = { ...typed, sourceKind: 'file', sourceRef: 'List row 2', statedOn: '2026-01-10' };
    await w.t.kernel.execute(recordStoreFact, agent, { siteId: w.siteId, ...row }, 'test');
    const waiting = await facts();
    expect(waiting).toHaveLength(2);
    expect(waiting.find((r) => r.stated?.fact === 'sensor_count')).toMatchObject({
      ...{ siteId: w.siteId, clientId: w.clientId },
      stated: { used: null, values: ['3'], source: 'List row 2', sensors: typed.sensors },
    });
    expect(waiting.find((r) => r.stated?.fact === 'installation_date')?.stated?.values).toEqual([
      '2026-01-13',
      '2026-01-14',
    ]);
    expect(await facts(undefined, rnd)).toEqual([]);

    const settle = {
      siteId: w.siteId,
      fact: 'installation_date',
      value: '2026-01-14',
      reason: 'Report seen',
    };
    await w.t.kernel.execute(settleStoreFact, pm, settle, 'test');
    expect((await facts()).map((r) => r.stated?.fact)).toEqual(['sensor_count']);
    // Two statements settled together: one line.
    expect(await facts('decided')).toMatchObject([
      {
        stated: { fact: 'installation_date', used: null, values: ['2026-01-14'] },
        decided: { decision: 'confirmed', by: pm.id, reason: 'Report seen' },
      },
    ]);
    expect(await facts('decided', rnd)).toEqual([]);
  });
});
