// commercial.countryCompliance.read — P4 (D-45 (3)): a client's DPIA/LPA scope (per store or per country) and its active
// country records, by country and kind: status, reference, date, and whether a person confirmed it or it is still an AI
// proposal. Replaced records and other clients' records are left out. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, setComplianceScope } from '../../org/index.ts';
import { proposeCountry } from '../commands/propose-country.ts';
import { countryCompliance } from '../queries/country-compliance.ts';

const director = aStaffActor({ roles: ['director'] });
const agent = { ...director, via: 'mcp:test-agent' };
const other = aStaffActor();
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
const record = (
  clientId: string,
  countryCode: string,
  kind: string,
  status: string,
  reference: string,
  actor = director,
) =>
  t.kernel.execute(
    proposeCountry,
    actor,
    { clientId, countryCode, kind, status, reference, recordDate: '2026-11-20' },
    'test',
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(director, createClient.permission, setComplianceScope.permission, proposeCountry.permission);
  t.grant(director, countryCompliance.permission);
  ({ id: clientA } = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  const b = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  );
  await t.kernel.execute(setComplianceScope, director, { clientId: clientA, scope: 'country' }, 'test');
  await record(clientA, 'ES', 'lpa', 'pending', 'LPA-ES-1');
  await record(clientA, 'ES', 'lpa', 'approved', 'LPA-ES-2'); // replaces LPA-ES-1
  await record(clientA, 'ES', 'dpia', 'approved', 'DPIA-ES-1', agent); // an AI proposal, not confirmed
  await record(clientA, 'PT', 'lpa', 'pending', 'LPA-PT-1');
  await record(b.id, 'ES', 'lpa', 'approved', 'LPA-B-1');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('commercial.countryCompliance.read — P4 (D-45 (3))', () => {
  it("shows the client's scope and active records by country and kind", async () => {
    const r = await t.kernel.read(countryCompliance, director, { clientId: clientA });
    expect(r.scope).toBe('country');
    expect(r.records.map((x) => [x.countryCode, x.kind, x.status, x.reference, x.confirmed])).toEqual([
      ['ES', 'dpia', 'approved', 'DPIA-ES-1', false],
      ['ES', 'lpa', 'approved', 'LPA-ES-2', true],
      ['PT', 'lpa', 'pending', 'LPA-PT-1', true],
    ]);
  });

  it('refuses an actor without the permission', async () => {
    await expect(t.kernel.read(countryCompliance, other, { clientId: clientA })).rejects.toBeInstanceOf(
      Forbidden,
    );
  });
});
