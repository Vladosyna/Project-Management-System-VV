// An agent sees what a store lacks and answers it in one call; each item stands on its own and waits for a person.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { proposeRecord, siteCommercial } from '@ocs/core/commercial';
import { openTestKernel, type TestKernel } from '@ocs/core/kernel';
import { createClient, createSite, siteList } from '@ocs/core/org';
import { createAction, createAiProposal, openFields } from '@ocs/core/work';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createOcsMcpServer } from '../server.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const clients: Client[] = [];
const connect = async (actor: typeof pm) => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createOcsMcpServer(t.kernel, actor).connect(serverSide);
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(clientSide);
  clients.push(client);
  return client;
};
const call = async (client: Client, name: string, args: Record<string, unknown>) => {
  const r = (await client.callTool({ name, arguments: args })) as { content: { text: string }[] };
  return r.content.map((c) => JSON.parse(c.text) as Record<string, unknown>);
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const setup = aStaffActor({ roles: ['director'] });
  t.grant(setup, createClient.permission, createSite.permission);
  t.grant(pm, openFields.permission, siteList.permission, siteCommercial.permission);
  t.grant(pm, proposeRecord.permission, createAiProposal.permission, createAction.permission);
  const a = await t.kernel.execute(createClient, setup, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 001', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, setup, { clientId: a.id, ...place }, 'test'));
});
afterAll(async () => {
  await Promise.all(clients.map((c) => c.close()));
  await t.close();
  await testDb.drop();
});

it('an answer about a store says what is empty; one call fills it, a refusal holds nothing back', async () => {
  const agent = await connect({ ...pm, via: 'mcp:test-agent' });
  const [, hint] = await call(agent, 'commercial_site_read', { siteId });
  expect(hint?.first).toEqual(expect.arrayContaining(['Client PO']));

  const po = { siteId, kind: 'client_po', reference: 'PO-T1', recordDate: '2026-12-01' };
  const money = { amount: '100.00', currency: 'EUR' };
  const [done] = await call(agent, 'work_openFields_fill', {
    items: [
      { tool: 'commercial.record.propose', input: { ...po, money, sourceRef: '<po@client-a.example>' } },
      { tool: 'commercial.record.propose', input: { ...po, reference: undefined } },
      // A direct write is not taken here, although this person may do it.
      { tool: 'work.action.create', input: { title: 'Call the market' } },
    ],
  });
  expect(done).toMatchObject({
    ...{ accepted: 1, refused: 2 },
    results: [{ ok: true }, { ok: false, error: 'validation_failed' }, { ok: false, error: 'unknown_tool' }],
  });
  expect(await countRows(testDb.url, 'commercial_record WHERE confirmed_at IS NULL')).toBe(1);
  const [, after] = await call(agent, 'commercial_site_read', { siteId });
  expect(after?.first).not.toContain('Client PO');
});

it('a person without an agent does not get it: their entries would count at once', async () => {
  const person = await connect(pm);
  const { tools } = await person.listTools();
  expect(tools.map((x) => x.name)).not.toContain('work_openFields_fill');
  expect(await call(person, 'work_openFields_fill', { items: [] })).toMatchObject([{ error: 'forbidden' }]);
});
