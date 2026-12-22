import { expect, it } from 'vitest';
import { CASE_VIEWS, caseViewOf, inCaseView } from '../case-views.ts';

const views = (status: string, eta: string | null = null, waitingOn: 'client' | 'partner' | null = null) =>
  CASE_VIEWS.filter((v) => inCaseView({ status, eta, waitingOn }, v));

it('puts each case in the views it belongs to', () => {
  expect(views('new')).toEqual(['open', 'noEta']);
  expect(views('in_progress', '2026-12-24')).toEqual(['open']);
  expect(views('waiting', '2026-12-24', 'client')).toEqual(['open', 'client']);
  expect(views('waiting', '2026-12-24', 'partner')).toEqual(['open']);
  expect(views('resolved')).toEqual(['open']);
  expect(views('closed')).toEqual(['closed']);
  expect(caseViewOf('nonsense')).toBe('open');
});
