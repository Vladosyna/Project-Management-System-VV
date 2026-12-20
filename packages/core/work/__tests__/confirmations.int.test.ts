// Issue 295: the Proposals page counts every record that waits for a person, per kind, client and store; a kind
// shows only to roles that may confirm it. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { proposeRecord } from '../../commercial/index.ts';
import { openConfirmations } from '../queries/confirmations.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const rnd = aStaffActor({ roles: ['rnd'] });
let w: WorkWorld;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, proposeRecord.permission, openConfirmations.permission);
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
  it('counts unconfirmed commercial records per store for a role that confirms them', async () => {
    const rows = await w.t.kernel.read(openConfirmations, pm, {});
    expect(rows.filter((r) => r.kind === 'commercial')).toEqual([
      { kind: 'commercial', clientId: w.clientId, siteId: w.siteId, n: 2 },
    ]);
  });

  it('leaves out kinds the role may not confirm', async () => {
    const rows = await w.t.kernel.read(openConfirmations, rnd, {});
    expect(rows.some((r) => r.kind === 'commercial')).toBe(false);
  });
});
