// files.audited.link — D-46: matched files from the DingTalk audit are linked to their projects by their DingTalk
// link (no EU copy), confirmed by the PM; a second run skips them; an AI agent may not link. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { linkAudited } from '../commands/link-audited.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const match = (dentryId: string) => ({
  siteId,
  dentryId,
  url: `https://drive.example.invalid/${dentryId}`,
  name: `01_PO-${dentryId}.pdf`,
  sizeBytes: 1200,
  slot: '01',
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, linkAudited.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    {
      clientId: a.id,
      countryCode: 'PT',
      cityCode: 'LIS',
      cityName: 'Lisbon',
      standard: 'S',
      name: 'Store 001',
    },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('files.audited.link (D-46)', () => {
  it('links matched files by their DingTalk link, confirmed, with no EU copy; a second run skips them', async () => {
    expect(await t.kernel.execute(linkAudited, pm, { files: [match('d1'), match('d2')] }, 'test')).toEqual({
      linked: 2,
      skipped: 0,
    });
    expect(
      await countRows(
        testDb.url,
        "stored_file WHERE uploaded_via = 'dingtalk_audit' AND object_key IS NULL AND confirmed_at IS NOT NULL",
      ),
    ).toBe(2);
    expect(await t.kernel.execute(linkAudited, pm, { files: [match('d1'), match('d3')] }, 'test')).toEqual({
      linked: 1,
      skipped: 1,
    });
  });

  it('refuses an AI agent and an unknown project', async () => {
    await expect(
      t.kernel.execute(linkAudited, agent, { files: [match('d9')] }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(
      t.kernel.execute(
        linkAudited,
        pm,
        { files: [{ ...match('d8'), siteId: '00000000-0000-4000-8000-000000000000' }] },
        'test',
      ),
    ).rejects.toBeInstanceOf(NotFound);
  });
});
