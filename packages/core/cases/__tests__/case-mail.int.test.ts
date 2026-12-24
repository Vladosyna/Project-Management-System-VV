// Case mailbox — E7 AC1–AC3 (D-08): a letter comes in once; its tag or its thread puts it into the case, any other waits for a
// person, who puts it into a case or says it is not about one. Invented letters only.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient } from '../../org/index.ts';
import * as cases from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const job = systemActor('case-mail');
let testDb: TestDatabase;
let t: TestKernel;
let first: { id: string; number: string };
let second: { id: string; number: string };

let minute = 0;
const letter = (messageId: string, subject: string, references: string[] = []) => ({
  ...{ messageId, subject, references, direction: 'in' as const, fromName: 'Person One' },
  ...{ fromAddress: 'person@client-a.example', body: 'A letter', attachmentNames: ['photo.jpg'] },
  files: [] as object[],
  sentAt: new Date(Date.UTC(2026, 11, 2, 8, minute++)).toISOString(),
});
const receive = (...letters: ReturnType<typeof letter>[]) =>
  t.kernel.execute(cases.receiveMail, job, { letters }, 'system');
const inbox = () => t.kernel.read(cases.mailInbox, pm, {});
const subjects = async (caseId: string) =>
  (await t.kernel.read(cases.caseLetters, pm, { caseId })).map((m) => m.subject);
const link = (mailId: string, caseId: string, actor = pm) =>
  t.kernel.execute(cases.linkMail, actor, { mailId, caseId }, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(job, cases.receiveMail.permission);
  t.grant(pm, createClient.permission, ...Object.values(cases.casesPermissions));
  const input = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, pm, input, 'test');
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', 'pm@example.com', 'staff')`,
    [pm.id],
  );
  const open = (title: string) =>
    t.kernel.execute(
      cases.openCase,
      pm,
      { clientId, title, type: 'data', priority: 'P1', ownerId: pm.id, source: { kind: 'mail' } },
      'test',
    );
  first = await open('No data');
  second = await open('Wrong counts');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('the tag puts a letter into its case, the answer follows its thread, and a second read changes nothing', async () => {
  const tagged = letter('<a1@x>', `RE: [${first.number}] No data`);
  const answer = letter('<a2@x>', 'RE: No data', ['<a1@x>']);
  // In any order: the older letter is taken first.
  expect(await receive(answer, tagged)).toEqual({ linked: 2, inbox: 0, repeated: 0, files: 0 });
  const audits = await countRows(testDb.url, 'audit_event');
  expect(await receive(tagged, answer)).toEqual({ linked: 0, inbox: 0, repeated: 2, files: 0 });
  expect(await countRows(testDb.url, 'audit_event')).toBe(audits);
  expect(await subjects(first.id)).toEqual([tagged.subject, answer.subject]);
});

it('a letter nobody can place waits; a person places it, its thread goes along and later answers follow', async () => {
  await receive(letter('<b1@x>', 'Counts look wrong'), letter('<b2@x>', 'RE: Counts', ['<b1@x>']));
  await receive(letter('<c1@x>', '[CS-9999] no such case'));
  const waiting = await inbox();
  expect(waiting.map((m) => m.subject)).toEqual([
    'Counts look wrong',
    'RE: Counts',
    '[CS-9999] no such case',
  ]);
  const id = waiting[0]?.id ?? '';
  await expect(link(id, second.id, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
  expect(await link(id, second.id)).toEqual({ linked: 2 });
  await expect(link(id, second.id)).rejects.toBeInstanceOf(RuleViolation);
  expect(await receive(letter('<b3@x>', 'RE: Counts', ['<b1@x>', '<b2@x>']))).toMatchObject({ linked: 1 });
  expect(await subjects(second.id)).toHaveLength(3);
});

it('a letter that is not about a case leaves the inbox with a reason and may still be placed later', async () => {
  const [left] = await inbox();
  const mailId = left?.id ?? '';
  const dismiss = (reason: string) => t.kernel.execute(cases.dismissMail, pm, { mailId, reason }, 'test');
  await dismiss('An advertisement');
  expect(await inbox()).toEqual([]);
  await expect(dismiss('Again')).rejects.toBeInstanceOf(RuleViolation);
  expect(await link(mailId, first.id)).toEqual({ linked: 1 });
});

it('D-95: a letter keeps its files once, also one read before them; R&D opens them only in a case', async () => {
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const file = (position: number, name: string) => ({
    ...{ position, sha256: hash(name), sizeBytes: 9, mimeType: 'application/pdf' },
    objectKey: `mail/${hash('<d1@x>')}/${String(position)}-${hash(name)}`,
  });
  const names = ['order.pdf', 'tool.exe', 'plan.pdf'];
  const bare = { ...letter('<d1@x>', 'An order'), attachmentNames: names };
  const full = { ...bare, files: [file(0, 'order'), file(2, 'plan')] };
  expect(await receive(bare)).toMatchObject({ inbox: 1, files: 0 });
  expect(await receive(full)).toEqual({ linked: 0, inbox: 0, repeated: 1, files: 2 });
  expect(await receive(full)).toMatchObject({ repeated: 1, files: 0 });
  await expect(receive({ ...bare, files: [file(3, 'none')] })).rejects.toThrow();
  await expect(receive({ ...bare, files: [{ ...file(0, 'x'), mimeType: 'text/html' }] })).rejects.toThrow();

  const waiting = (await inbox()).find((m) => m.subject === 'An order');
  expect(waiting?.files.map((f) => f.position)).toEqual([0, 2]);
  const fileId = waiting?.files[1]?.id ?? '';
  const open = (actor = pm) => t.kernel.read(cases.mailFile, actor, { fileId });
  expect(await open()).toMatchObject({ name: 'plan.pdf', mimeType: 'application/pdf' });
  const engineer = aStaffActor({ roles: ['rnd'] });
  t.grant(engineer, cases.mailFile.permission);
  await expect(open(engineer)).rejects.toBeInstanceOf(NotFound);
  await link(waiting?.id ?? '', first.id);
  expect(await open(engineer)).toMatchObject({ name: 'plan.pdf' });
  const outsider = aStaffActor({ roles: ['sales'] });
  await expect(open(outsider)).rejects.toBeInstanceOf(Forbidden);
});
