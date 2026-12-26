// SOP-DEL-04 §3: the Site Information Cards of CIP-S and CIP-L as forms. The data goes through forms.template.create
// unchanged, so every key is unique and every condition names an earlier field and one of its answers.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { installerFactKeys } from '../installer-facts.config.ts';
import { recheckTopics } from '../recheck.config.ts';
import { marketInputV2 } from '../templates/market-input-v2.ts';
import { siteCardL } from '../templates/site-card-l-v1.ts';
import { siteCardS } from '../templates/site-card-s-v1.ts';

const director = aStaffActor({ roles: ['director'] });
const cards = [siteCardS, siteCardL];
let testDb: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(director, createTemplate.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('Site Information Cards (SOP-DEL-04 §3)', () => {
  it.each(cards)('$name is a base template that forms.template.create accepts as it is', async (card) => {
    expect(card).not.toHaveProperty('clientId');
    const { id } = await t.kernel.execute(createTemplate, director, card, 'test');
    expect(await countRows(testDb.url, 'form_field WHERE template_id = $1', [id])).toBe(card.fields.length);
  });

  it('asks the readiness of CIP-S §2 and CIP-L §4 by D−2; the points of the accuracy verification hold nothing back', () => {
    const items = (card: (typeof cards)[number], due: string | undefined) =>
      card.fields.filter((f) => f.type === 'checklist_item' && f.dueOffset === due);
    expect(items(siteCardS, 'd_minus_2')).toHaveLength(8);
    expect(items(siteCardS, 'd_minus_2').filter((f) => f.requirement === 'optional')).toMatchObject([
      { key: 'c_nvr' },
    ]);
    expect(items(siteCardL, 'd_minus_2')).toHaveLength(6);
    expect(items(siteCardL, undefined).map((f) => f.requirement)).toEqual([
      'optional',
      'optional',
      'optional',
    ]);
  });

  it('keeps every contact person off the installer’s page (CLAUDE.md §3 rule 7)', () => {
    const contacts = cards.flatMap((c) =>
      c.fields.filter((f) => f.guidanceEn?.includes('Business contact details only')).map((f) => f.key),
    );
    expect(contacts).toHaveLength(12);
    for (const key of [...contacts, 'access_approval', 'visit_notice', 'delivery_address', 'network_owner'])
      expect(installerFactKeys as readonly string[]).not.toContain(key);
  });

  it('every question named by the installer’s page and by R43 exists on a shipped form', () => {
    const known = new Set([marketInputV2, ...cards].flatMap((c) => c.fields.map((f) => f.key)));
    for (const key of [...installerFactKeys, ...Object.values(recheckTopics).flat()])
      expect(known, key).toContain(key);
  });
});
