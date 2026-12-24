// E7 AC3: a letter becomes a task of a store and leaves the inbox; a sorted letter makes no second task. Invented letters.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { NotFound, openTestKernel, RuleViolation, systemActor, type TestKernel } from '@ocs/core/kernel';
import { casesPermissions, mailInbox, receiveMail } from '@ocs/core/cases';
import { createClient, createSite } from '@ocs/core/org';
import { createAction } from '@ocs/core/work';
import { letterToAction } from '../letter-action.ts';

const pm = aStaffActor({ roles: ['pm'] });
const job = systemActor('case-mail');
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(job, receiveMail.permission);
  t.grant(pm, createClient.permission, createSite.permission, createAction.permission);
  t.grant(pm, casesPermissions.mailInbox, casesPermissions.dismissMail);
  const client = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store 001' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId: client.id, ...place }, 'test'));
  const letter = {
    ...{
      messageId: '<a@x>',
      references: [],
      direction: 'in',
      subject: 'New opening hours',
      body: 'From May.',
    },
    ...{ fromAddress: 'person@client-a.example', fromName: null, attachmentNames: [] },
    sentAt: '2026-12-02T08:00:00.000Z',
  };
  await t.kernel.execute(receiveMail, job, { letters: [letter] }, 'system');
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('makes one task with the letter as its source, and takes the letter off the list', async () => {
  const inbox = () => t.kernel.read(mailInbox, pm, {});
  const mailId = (await inbox())[0]?.id ?? '';
  const make = (site: string) =>
    letterToAction(t.kernel, pm, mailId, {
      ...{ siteId: site, title: 'Update the hours', owner: { name: 'Person 01' }, due: '2026-12-10' },
      visibility: 'client', // never taken from here: a letter's task is internal
    });
  await expect(make(randomUUID())).rejects.toBeInstanceOf(NotFound);
  expect(await inbox()).toHaveLength(1);
  await make(siteId);
  expect(await inbox()).toHaveLength(0);
  await expect(make(siteId)).rejects.toBeInstanceOf(RuleViolation);
  expect(
    await countRows(
      testDb.url,
      "action WHERE source_kind = 'mail' AND visibility = 'internal' AND source_ref = $1",
      ['person@client-a.example, 2026-12-02: New opening hours'],
    ),
  ).toBe(1);
});
