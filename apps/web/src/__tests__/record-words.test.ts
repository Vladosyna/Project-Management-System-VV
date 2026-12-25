// Visual audit of 25 Dec, step 4: no codes and no raw dates on the screen; one count for Today and the menu.
import { translate } from '@ocs/i18n';
import { expect, it } from 'vitest';
import type { CaseRow, ProgrammeTrackerRow, SiteSummary } from '../api.ts';
import { myWork } from '../my-work.ts';
import { agentName, platformWord, recordWords } from '../record-words.ts';

const en = { language: 'en', t: (k: Parameters<typeof translate>[1]) => translate('en', k) } as never;

it('says what a record is, and keeps its reference', () => {
  expect(recordWords(en, 'client_po PO-1 2020-12-23')).toBe('Client PO PO-1 Wed 23 Dec 2020');
  expect(recordWords(en, 'photo_of_the_entrance.jpg')).toBe('photo_of_the_entrance.jpg');
  expect(agentName('mcp:assistant')).toBe('assistant');
  expect(platformWord('IN_PROGRESS')).toBe('In progress');
});

it('counts the stores and cases of one person', () => {
  const site = (id: string, pmId: string) => ({ id, pmId, extraPmIds: [] }) as unknown as SiteSummary;
  const row = (siteId: string, plannedInstallationDate: string | null, stage: string | null = null) =>
    ({ siteId, plannedInstallationDate, stage, status: 'open' }) as unknown as ProgrammeTrackerRow;
  const mine = myWork('me', '2026-12-25', {
    sites: [site('a', 'me'), site('b', 'me'), site('c', 'other')],
    tracker: [row('a', '2026-12-01'), row('b', '2026-12-01', 'installed'), row('c', '2026-12-01')],
    cases: [{ id: '1', ownerId: 'me', status: 'closed' }] as unknown as CaseRow[],
  });
  expect(mine.projects.map((r) => r.siteId)).toEqual(['a']);
  expect(mine.cases).toEqual([]);
});
