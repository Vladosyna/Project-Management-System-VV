// The views of the case list (D-69): what is open, what has no ETA, what waits for the client, what is closed.
import type { CaseRow } from './api.ts';

export const CASE_VIEWS = ['open', 'noEta', 'client', 'closed'] as const;
export type CaseView = (typeof CASE_VIEWS)[number];

export const caseViewOf = (value: string): CaseView => CASE_VIEWS.find((v) => v === value) ?? 'open';

export function inCaseView(c: Pick<CaseRow, 'status' | 'eta' | 'waitingOn'>, view: CaseView): boolean {
  if (view === 'closed') return c.status === 'closed';
  if (c.status === 'closed') return false;
  if (view === 'noEta') return c.eta === null && c.status !== 'resolved';
  if (view === 'client') return c.status === 'waiting' && c.waitingOn === 'client';
  return true;
}
