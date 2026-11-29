// forms.request.open — MI-1 (D-37): a PM or director opens a store's Market Input request on a template version that
// applies to the store's client (a base template, or one of that client); one active request per store and template
// name, whatever the version (review of #210).
// It starts as not started. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';

const director = aStaffActor({ roles: ['director'] });
const sales = aStaffActor({ roles: ['sales'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteA: string;
let base: string;
let ofClientB: string;
const field = {
  key: 'store_id',
  section: 'A1',
  labelEn: 'Store ID',
  labelZh: '门店编号',
  type: 'text',
  requirement: 'required',
  answeredBy: 'market',
};
const open = (input: Record<string, unknown>, actor = director) =>
  t.kernel.execute(openRequest, actor, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    director,
    createClient.permission,
    createSite.permission,
    createTemplate.permission,
    openRequest.permission,
  );
  const a = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const b = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  );
  const place = {
    clientId: a.id,
    countryCode: 'ES',
    cityCode: 'MAD',
    cityName: 'Madrid',
    name: 'Store',
    standard: 'S',
  };
  ({ id: siteA } = await t.kernel.execute(createSite, director, place, 'test'));
  ({ id: base } = await t.kernel.execute(
    createTemplate,
    director,
    { name: 'Market Input', version: 1, fields: [field] },
    'test',
  ));
  ({ id: ofClientB } = await t.kernel.execute(
    createTemplate,
    director,
    { name: 'Client B input', version: 1, clientId: b.id, fields: [field] },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('forms.request.open — MI-1', () => {
  it('opens one request per store and template, not started, with its due date', async () => {
    await open({ siteId: siteA, templateId: base, dueOn: '2026-12-10' });
    expect(
      await countRows(
        testDb.url,
        "form_request WHERE site_id = $1 AND status = 'not_started' AND due_on = '2026-12-10'",
        [siteA],
      ),
    ).toBe(1);
    await expect(open({ siteId: siteA, templateId: base })).rejects.toBeInstanceOf(Conflict);
  });

  it('one active Market Input request per store, whatever the version: v2 while v1 is open is a Conflict', async () => {
    const v2 = await t.kernel.execute(
      createTemplate,
      director,
      { name: 'Market Input', version: 2, fields: [field] },
      'test',
    );
    await expect(open({ siteId: siteA, templateId: v2.id })).rejects.toBeInstanceOf(Conflict);
    expect(await countRows(testDb.url, 'form_request WHERE site_id = $1', [siteA])).toBe(1);
  });

  it("refuses another client's template, an unknown store or template, and a role without the permission", async () => {
    await expect(open({ siteId: siteA, templateId: ofClientB })).rejects.toBeInstanceOf(RuleViolation);
    await expect(open({ siteId: randomUUID(), templateId: base })).rejects.toBeInstanceOf(NotFound);
    await expect(open({ siteId: siteA, templateId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(open({ siteId: siteA, templateId: base }, sales)).rejects.toBeInstanceOf(Forbidden);
  });
});
