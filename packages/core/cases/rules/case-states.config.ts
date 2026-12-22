// domain/case-rules.md, States: where a case may move from each status. Read by the command and by the case view.
export const STATUS_TARGETS = [
  'triaged',
  'in_progress',
  'waiting',
  'fix_ready',
  'verifying',
  'resolved',
] as const;
export type CaseStatus = (typeof STATUS_TARGETS)[number] | 'new' | 'closed';
export const NEXT_STATUS: Record<CaseStatus, readonly CaseStatus[]> = {
  new: ['triaged', 'waiting'],
  triaged: ['in_progress', 'waiting'],
  in_progress: ['waiting', 'fix_ready'],
  waiting: ['triaged', 'in_progress', 'fix_ready'],
  fix_ready: ['verifying', 'in_progress'],
  verifying: ['resolved', 'in_progress'],
  resolved: ['in_progress'],
  closed: [],
};
