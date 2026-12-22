// work — Actions, comments, visits and the project feed (SOP-DEL-03, E5)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { workPermissions } from './permissions.ts';
export { createAction } from './commands/create-action.ts';
export { setNextStep } from './commands/set-next-step.ts';
export { completeAction } from './commands/complete-action.ts';
export { openActions } from './queries/open-actions.ts';
export { addComment } from './commands/add-comment.ts';
export { commentToAction } from './commands/comment-to-action.ts';
export { recordVisit } from './commands/record-visit.ts';
export { projectFeed } from './queries/project-feed.ts';
export { staffList } from './queries/staff-list.ts';
export { raiseAlert } from './commands/raise-alert.ts';
export { resolveAlert } from './commands/resolve-alert.ts';
export { flagLeaver } from './commands/flag-leaver.ts';
export { transferOwner } from './commands/transfer-owner.ts';
export { assignPm } from './commands/assign-pm.ts';
export { assignPmBulk } from './commands/assign-pm-bulk.ts';
export { saveNote } from './commands/save-note.ts';
export { archiveNote } from './commands/archive-note.ts';
export { projectNotes } from './queries/project-notes.ts';
export { hideFeedItem } from './commands/hide-feed-item.ts';
export { unhideFeedItem } from './commands/unhide-feed-item.ts';
export { companyFeed } from './queries/company-feed.ts';
export { createAiProposal } from './commands/create-proposal.ts';
export { decideAiProposal } from './commands/decide-proposal.ts';
export { openAiProposals } from './queries/open-proposals.ts';
export { openConfirmations, type Confirmation } from './queries/confirmations.ts';
export { search, type SearchHit } from './queries/search.ts';
