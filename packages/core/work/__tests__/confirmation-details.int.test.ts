// Audit of 25 Dec: a record to confirm shows its document, amount and every store it covers, so nobody confirms money
// unseen. Invented figures and names only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { confirmRecord, linkSites, proposeRecord } from '../../commercial/index.ts';
import { createSite } from '../../org/index.ts';
import { openConfirmations, type Confirmation } from '../queries/confirmations.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
let second: string;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createSite.permission, openConfirmations.permission, proposeRecord.permission);
  w.t.grant(pm, linkSites.permission, confirmRecord.permission);
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  ({ id: second } = await w.t.kernel.execute(createSite, pm, { clientId: w.clientId, ...place }, 'test'));
});
afterAll(async () => {
  await w.close();
});

const waiting = async (kind: string): Promise<Confirmation | undefined> =>
  (await w.t.kernel.read(openConfirmations, pm, {})).find((r) => r.kind === kind);

it('a client PO with its amount, currency and both of its stores', async () => {
  const record = {
    ...{ siteId: w.siteId, kind: 'client_po', reference: 'PO-1', recordDate: '2026-11-20' },
    money: { amount: '500.00', currency: 'EUR', fxDate: '2026-11-20' },
    sourceRef: 'Message 0001',
  };
  const { id } = await w.t.kernel.execute(proposeRecord, agent, record, 'test');
  await w.t.kernel.execute(linkSites, pm, { recordId: id, siteIds: [second] }, 'test');
  const row = await waiting('commercial');
  expect(row).toMatchObject({
    ...{ siteId: w.siteId, sourceRef: 'Message 0001' },
    details: {
      ...{ what: 'client_po', reference: 'PO-1', on: '2026-11-20', who: null },
      money: { amount: '500.00', currency: 'EUR', eur: '500.00' },
    },
  });
  expect([...(row?.details?.siteIds ?? [])].sort()).toEqual([w.siteId, second].sort());
});
