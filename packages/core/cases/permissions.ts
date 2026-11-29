// cases permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

const STAFF = ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'] as const;

export const casesPermissions = {
  openCase: permission('cases.case.open', {
    description:
      'Open a case CS-nnnn for a client problem (E6 AC1): client, store, devices by SN, type, priority, accountable owner (staff), internal and client-facing title, triage facts, source. Starts as New and internal.',
    roles: ['director', 'pm', 'rnd'],
  }),
  caseDetail: permission('cases.caseDetail.read', {
    description:
      'The internal view of a case (staff): all fields, devices, work items and the case ETA = latest ETA of its open blocking work items (E6 AC1–AC2).',
    roles: [...STAFF],
  }),
  addWorkItem: permission('cases.workItem.add', {
    description:
      'Add a team work item (ALG, PLT, FW, DEL, TST) to a case with owner, blocking flag and first ETA (E6 AC2). An R&D work item needs the triage facts first: store, devices, firmware or algorithm version, time window, evidence (AC6).',
    roles: ['director', 'pm', 'rnd'],
  }),
  setWorkItemEta: permission('cases.workItemEta.set', {
    description:
      "Change a work item's ETA; every change needs a reason and is kept in the ETA history (E6 AC2, case-rules ETA).",
    roles: ['director', 'pm', 'rnd'],
  }),
  setCaseStatus: permission('cases.caseStatus.set', {
    description:
      'Move a case along its states (case-rules States): New, Triaged, In progress, Waiting (on client, partner or other team), Fix ready, Verifying, Resolved; a resolved case may be reopened.',
    roles: ['director', 'pm', 'rnd'],
  }),
  closeCase: permission('cases.case.close', {
    description:
      'Close a resolved case with root cause, category and fix type, and the linked change if any (E6 AC5).',
    roles: ['director', 'pm', 'rnd'],
  }),
  setWorkItemStatus: permission('cases.workItemStatus.set', {
    description:
      'Move a work item along its states (case-rules States): Open, Accepted, In progress, In review / test, Done; Needs info; Rejected with a reason.',
    roles: ['director', 'pm', 'rnd'],
  }),
  addCaseComment: permission('cases.caseComment.add', {
    description:
      'Add a comment to a case thread as staff, under a team label (delivery, platform, algorithms, firmware, testing); internal until a delivery person publishes it to the client (D-53).',
    roles: ['director', 'pm', 'rnd'],
  }),
  publishCaseComment: permission('cases.caseComment.publish', {
    description:
      "Publish a staff or R&D comment to the client, under its team name, never a person's name (D-53, case-rules Visibility).",
    roles: ['director', 'pm'],
  }),
  caseThread: permission('cases.caseThread.read', {
    description:
      'The full internal thread of a case: every comment with author, team, audience and who published it (D-53).',
    roles: [...STAFF],
  }),
  setCaseVisibility: permission('cases.caseVisibility.set', {
    description:
      'Open a case to the client with its client-facing title and committed client date, or take it back to internal (case-rules Visibility, D-53).',
    roles: ['director', 'pm'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
