import { expect, it } from 'vitest';
import { plainSubject, suggestFor } from './mail-suggest.ts';

const sites = ['007', '0071', '008'].map((n) => ({
  id: n,
  projectId: `CLIENTA-GR-ATH-${n}`,
  clientId: 'a',
}));
const cases = [
  { id: '1', number: 'CS-0001', status: 'in_progress', siteId: '007' },
  { id: '2', number: 'CS-0002', status: 'closed', siteId: '007' },
  { id: '3', number: 'CS-0003', status: 'new', siteId: null },
];
const about = (subject: string, body = '') => {
  const s = suggestFor({ subject, body }, cases, sites);
  return [s.site?.id ?? null, s.cases.map((c) => c.id)];
};

it('a case it names, else the open cases of the one store it names; the subject before the text', () => {
  expect(about('Question on cs-0003')).toEqual([null, ['3']]);
  expect(about('CLIENTA-GR-ATH-007: no data')).toEqual(['007', ['1']]);
  expect(about('No data', 'at (clienta-gr-ath-007).')).toEqual(['007', ['1']]);
  expect(about('CLIENTA-GR-ATH-008', 'see CS-0003')).toEqual(['008', []]);
});

it('says nothing when it names none, or two stores', () => {
  expect(about('Hello', 'CS-00031')).toEqual([null, []]);
  expect(about('CLIENTA-GR-ATH-007 and CLIENTA-GR-ATH-008')).toEqual([null, []]);
});

it('takes the marks of an answer off the subject', () => {
  expect(plainSubject('RE: Fwd: 回复：No data')).toBe('No data');
  expect(plainSubject('Report: no data')).toBe('Report: no data');
});
