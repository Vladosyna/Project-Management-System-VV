// cases — Cases CS-nnnn and team work items: one thread per client problem to the fix (E6, D-52)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { casesPermissions } from './permissions.ts';
export { openCase } from './commands/open-case.ts';
export { caseDetail } from './queries/case-detail.ts';
export { caseNumber, moveOpenCaseOwnership, openCaseWorkOf, storeOfCase } from './repository.ts';
export { saveCaseFacts } from './commands/save-case-facts.ts';
export { addWorkItem } from './commands/add-work-item.ts';
export { setWorkItemEta } from './commands/set-work-item-eta.ts';
export { setCaseStatus } from './commands/set-case-status.ts';
export { STATUS_TARGETS } from './rules/case-states.config.ts';
export { closeCase } from './commands/close-case.ts';
export { setWorkItemStatus } from './commands/set-work-item-status.ts';
export { addCaseComment } from './commands/add-case-comment.ts';
export { publishCaseComment } from './commands/publish-case-comment.ts';
export { caseThread } from './queries/case-thread.ts';
export { setCaseVisibility } from './commands/set-case-visibility.ts';
export { clientCaseComment } from './commands/client-case-comment.ts';
export { clientCases } from './queries/client-cases.ts';
export { clientDraft } from './queries/client-draft.ts';
export { caseAlerts, type CaseAlert } from './queries/case-alerts.ts';
export { caseList } from './queries/case-list.ts';
export { teamFigures } from './queries/team-figures.ts';
export { receiveMail } from './commands/receive-mail.ts';
export { linkMail } from './commands/link-mail.ts';
export { dismissMail } from './commands/dismiss-mail.ts';
export { caseLetters, mailFile, mailInbox } from './queries/mail.ts';
