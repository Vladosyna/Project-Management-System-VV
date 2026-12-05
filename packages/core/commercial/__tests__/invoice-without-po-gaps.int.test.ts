// commercial.gaps.read — R25 (domain/rules.md §25, P0; D-34 N2): an installer (supplier) invoice is recorded for a site
// with no client PO. Only confirmed records count on both sides: an AI agent's invoice that a person has not confirmed
// is not yet a fact. A batch PO covers its linked stores (D-45 (1)), as for R14. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import type { z } from 'zod';
import { openTestKernel, systemActor, type Command, type TestKernel } from '../../kernel/index.ts';
import { createJob, recordSupplierInvoice } from '../../installers/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { proposeRecord } from '../commands/propose-record.ts';
import { gaps } from '../queries/gaps.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const system = systemActor('commercial-alerts');
const partner = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
const NAMES = ['invoicedNoPo', 'invoicedWithPo', 'agentInvoice', 'noInvoice'] as const;
const ids = {} as Record<(typeof NAMES)[number], string>;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor = pm) =>
  t.kernel.execute(cmd, actor, input, 'test');

async function invoiced(siteId: string, reference: string, actor = pm) {
  const job = await run(createJob, { siteId, scope: 'full', sensorCount: 2, sowVersion: 'v1' });
  await run(
    recordSupplierInvoice,
    {
      jobId: job.id,
      partnerId: partner,
      reference,
      invoiceDate: '2026-12-01',
      amount: '240.00',
      currency: 'EUR',
      fxDate: '2026-12-01',
      sourceRef: 'Message 0001',
    },
    actor,
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, proposeRecord.permission, createJob.permission);
  t.grant(pm, recordSupplierInvoice.permission);
  t.grant(system, gaps.permission);
  await runAsOwner(
    testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Partner', 'GB')`,
    [partner],
  );
  const a = await run(createClient, { shortCode: 'CLIENTA', name: 'Client A' });
  const place = { clientId: a.id, countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' };
  for (const name of NAMES) ({ id: ids[name] } = await run(createSite, { ...place, name }));
  await invoiced(ids.invoicedNoPo, 'INV-1');
  await invoiced(ids.invoicedWithPo, 'INV-2');
  await run(proposeRecord, {
    siteId: ids.invoicedWithPo,
    kind: 'client_po',
    reference: 'PO-1',
    recordDate: '2026-11-20',
    money: { amount: '500.00', currency: 'EUR' },
  });
  await invoiced(ids.agentInvoice, 'INV-3', agent); // a proposal until a person confirms it
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('commercial.gaps.read — R25', () => {
  it('flags a confirmed installer invoice on a site with no client PO', async () => {
    const { sites } = await t.kernel.read(gaps, system, {});
    const r25 = Object.fromEntries(
      Object.entries(ids).map(([name, id]) => [name, sites.find((s) => s.siteId === id)?.r25]),
    );
    expect(r25).toEqual({ invoicedNoPo: true, invoicedWithPo: false, agentInvoice: false, noInvoice: false });
  });
});
