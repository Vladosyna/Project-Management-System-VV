// tickets.message.send, claim, finish and list — D-65 (3): a person's comment is sent once, never by an AI agent.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
  ValidationFailed,
} from '../../kernel/index.ts';
import { claimMessage, finishMessage, messageList, sendMessage } from '../index.ts';

const worker = systemActor('platform-tickets');
const pm = aStaffActor({ roles: ['pm'] });
const [clientId, linked, unlinked] = [randomUUID(), randomUUID(), randomUUID()];
let testDb: TestDatabase;
let t: TestKernel;
const send = (body: string, more: object = {}, actor = pm) =>
  t.kernel.execute(sendMessage, actor, { ticketId: linked, body, clientWillRead: true, ...more }, 'test');
const claim = async () => (await t.kernel.execute(claimMessage, worker, {}, 'system')).message;
const finish = (actor: typeof pm, messageId: string, outcome: string) =>
  t.kernel.execute(finishMessage, actor, { messageId, outcome }, 'test');
const statusOf = async (id: string) =>
  (await t.kernel.read(messageList, pm, { ticketId: linked })).find((m) => m.id === id)?.status;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, sendMessage.permission, finishMessage.permission, messageList.permission);
  t.grant(worker, claimMessage.permission, finishMessage.permission);
  const owner = (sql: string, values: unknown[]) => runAsOwner(testDb.url, sql, values);
  await owner(`INSERT INTO client (id, short_code, name) VALUES ($1, 'CLIENTA', 'Client A')`, [clientId]);
  await owner(`INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Example Installers', 'ES')`, [
    randomUUID(),
  ]);
  await owner(
    `INSERT INTO platform_ticket (id, center, external_id, client_id, title, status, ticket_created_at)
     VALUES ($1, 'eu', '9001', $3, 'Linked', 'ASSIGNED', now()), ($2, 'eu', '9002', NULL, 'Not linked', 'ASSIGNED', now())`,
    [linked, unlinked, clientId],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('only a person who confirmed the preview sends, on a linked ticket, without what a client may not read', async () => {
  await expect(send('Hello', {}, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
  await expect(send('Hello', { clientWillRead: false })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(send('Hello', { ticketId: unlinked })).rejects.toBeInstanceOf(RuleViolation);
  await expect(send('Example Installers come on Monday')).rejects.toBeInstanceOf(RuleViolation);
  expect(await claim()).toBeNull();
});

it('a comment is taken once; the same words are not sent again', async () => {
  const { id } = await send('The device is online again');
  await expect(send('The device is online again')).rejects.toBeInstanceOf(Conflict);
  expect(await claim()).toEqual({ id, externalId: '9001', body: 'The device is online again', lost: false });
  expect(await claim()).toBeNull();
  await finish(worker, id, 'sent');
  expect(await statusOf(id)).toBe('sent');
  await expect(finish(pm, id, 'failed')).rejects.toBeInstanceOf(RuleViolation);
});

it('an interrupted send becomes unclear and only a person settles it', async () => {
  const { id } = await send('Please check the counts');
  await claim();
  await runAsOwner(
    testDb.url,
    `UPDATE platform_ticket_message SET attempted_at = now() - interval '1 hour' WHERE id = $1`,
    [id],
  );
  expect(await claim()).toMatchObject({ id, lost: true });
  expect(await claim()).toBeNull();
  await expect(finish(worker, id, 'sent')).rejects.toBeInstanceOf(RuleViolation);
  await finish(pm, id, 'failed');
  // Settled as not arrived: the same words may be sent again.
  await expect(send('Please check the counts')).resolves.toBeDefined();
});
