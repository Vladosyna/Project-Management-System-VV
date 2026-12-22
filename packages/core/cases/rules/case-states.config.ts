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

/** The same for a work item; Done and Rejected are final. */
export const ITEM_TARGETS = [
  'accepted',
  'in_progress',
  'in_review',
  'done',
  'needs_info',
  'rejected',
] as const;
export type ItemStatus = (typeof ITEM_TARGETS)[number] | 'open';
export const NEXT_ITEM_STATUS: Record<ItemStatus, readonly ItemStatus[]> = {
  open: ['accepted', 'needs_info', 'rejected'],
  accepted: ['in_progress', 'needs_info', 'rejected'],
  in_progress: ['in_review', 'done', 'needs_info'],
  in_review: ['done', 'in_progress'],
  needs_info: ['accepted', 'in_progress', 'rejected'],
  done: [],
  rejected: [],
};
