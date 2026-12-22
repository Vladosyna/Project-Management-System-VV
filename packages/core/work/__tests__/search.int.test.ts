// Top-bar search on the server (Vlad, 22 Dec): PO references by part of the text, any case; only for roles that
// may read commercial records. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { proposeRecord } from '../../commercial/index.ts';
import { search } from '../queries/search.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
let w: WorkWorld;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, proposeRecord.permission, search.permission);
  w.t.grant(rnd, search.permission);
  await w.t.kernel.execute(
    proposeRecord,
    pm,
    { siteId: w.siteId, kind: 'client_po', reference: 'PO-TEST-4711', recordDate: '2026-11-20' },
    'test',
  );
});

afterAll(async () => {
  await w.close();
});

describe('work.search.run', () => {
  it('finds a PO by part of its reference, any case, with its store', async () => {
    const rows = await w.t.kernel.read(search, pm, { q: 'test-47' });
    expect(rows).toEqual([{ kind: 'commercial', siteId: w.siteId, label: 'client_po PO-TEST-4711' }]);
  });

  it('treats % and _ as plain text', async () => {
    expect(await w.t.kernel.read(search, pm, { q: '%%%' })).toEqual([]);
  });

  it('leaves out sources the role may not read', async () => {
    expect(await w.t.kernel.read(search, rnd, { q: 'test-47' })).toEqual([]);
  });
});
