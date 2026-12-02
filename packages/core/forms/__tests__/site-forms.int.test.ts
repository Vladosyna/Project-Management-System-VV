// forms.siteForms.read — MI-2 (D-37): a store's forms for staff. Its active requests, and the active templates that
// apply to it (a base template, or one of its client — and its programme and country if set) with no active request of
// the same name yet, so a PM can open one. Another client's template is never offered. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';
import { siteForms } from '../queries/site-forms.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor();
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const ids: Record<string, string> = {};
const field = { key: 'store_contact', section: 'A1', labelEn: 'Contact', labelZh: '联系人', type: 'text' };
const template = (name: string, clientId?: string) =>
  t.kernel.execute(
    createTemplate,
    pm,
    {
      name,
      version: 1,
      ...(clientId ? { clientId } : {}),
      fields: [{ ...field, requirement: 'required', answeredBy: 'market' }],
    },
    'test',
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, createTemplate.permission);
  t.grant(pm, openRequest.permission, siteForms.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const b = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTB', name: 'Client B' }, 'test');
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  ));
  ids.base = (await template('Market Input')).id;
  ids.ownClient = (await template('Site survey', a.id)).id;
  ids.otherClient = (await template('Other survey', b.id)).id;
  await t.kernel.execute(openRequest, pm, { siteId, templateId: ids.base, dueOn: '2026-12-20' }, 'test');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('forms.siteForms.read — MI-2', () => {
  it("lists the store's open requests and the templates it can still open, never another client's", async () => {
    const forms = await t.kernel.read(siteForms, pm, { siteId });
    expect(forms.requests.map((r) => [r.templateName, r.version, r.status, r.dueOn])).toEqual([
      ['Market Input', 1, 'not_started', '2026-12-20'],
    ]);
    expect(forms.templates.map((x) => [x.id, x.name])).toEqual([[ids.ownClient, 'Site survey']]);
  });

  it('an unknown store is not found; an actor without the permission is refused', async () => {
    await expect(t.kernel.read(siteForms, pm, { siteId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(t.kernel.read(siteForms, other, { siteId })).rejects.toBeInstanceOf(Forbidden);
  });
});
