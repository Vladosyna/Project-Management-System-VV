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
    roles: [...STAFF, 'ai_agent'],
  }),
  addWorkItem: permission('cases.workItem.add', {
    description:
      'Add a team work item (ALG, PLT, FW, DEL, TST) to a case with owner, blocking flag and first ETA (E6 AC2). An R&D work item needs the triage facts first: store, devices, firmware or algorithm version, time window, evidence (AC6).',
    roles: ['director', 'pm', 'rnd'],
  }),
  saveCaseFacts: permission('cases.caseFacts.save', {
    description:
      'Complete the triage facts of an open case: store, device SNs (added, never removed), firmware or algorithm version, time window, evidence; R&D needs them all first (E6 AC6).',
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
    roles: [...STAFF, 'ai_agent'],
  }),
  setCaseVisibility: permission('cases.caseVisibility.set', {
    description:
      'Open a case to the client with its client-facing title and committed client date, or take it back to internal (case-rules Visibility, D-53).',
    roles: ['director', 'pm'],
  }),
  clientCaseComment: permission('cases.clientComment.add', {
    description:
      'A client user adds a comment to its own client-visible, open case; it is shown to the client and to staff at once (D-53). OCS sends nothing to anyone outside OCS.',
    roles: ['client'],
  }),
  clientCases: permission('cases.clientCases.read', {
    description:
      "The client's own view (D-53, E6 AC4): its client-visible cases with client title, simple status and committed date, and their published thread — never internal comments, internal ETA, R&D names or partner names.",
    roles: ['client'],
  }),
  clientDraft: permission('cases.clientDraft.read', {
    description:
      'The text of an update to the client on a shared case: client title, simple status, committed date and published updates only. A person checks, addresses and sends it from the own mailbox; OCS never does (E7 AC4).',
    roles: ['director', 'pm'],
  }),
  caseAlerts: permission('cases.alerts.read', {
    description:
      'For the hourly alert run: cases not triaged in time (R17), work items without an ETA (R18) or past it (R19), and clients owed an update (R20).',
    roles: ['system'],
  }),
  caseList: permission('cases.caseList.read', {
    description:
      'The cases list (staff): number, client, title, priority, status and visibility; open cases first (E6).',
    roles: [...STAFF, 'ai_agent'],
  }),
  teamFigures: permission('cases.teamFigures.read', {
    description:
      'One week in figures (staff), per team and never per person: work items added and done, time to the first ETA, on time, ETA slips; cases opened, complete at opening, first answer, reopened (case-rules Metrics).',
    roles: [...STAFF],
  }),
  receiveMail: permission('cases.mail.receive', {
    description:
      'For the mail job: letters of the case mailbox come in once by Message-ID; a tag [CS-nnnn] or a known thread puts a letter into its case, any other waits for a person (E7 AC1–AC2, D-08).',
    roles: ['system'],
  }),
  linkMail: permission('cases.mail.link', {
    description:
      'Put a letter into a case, with the letters of its thread that still wait; a person only (E7 AC3).',
    roles: ['director', 'pm'],
  }),
  dismissMail: permission('cases.mail.dismiss', {
    description:
      'Say that a letter of the inbox is not about a case, with the reason; a person only (E7 AC3).',
    roles: ['director', 'pm'],
  }),
  mailInbox: permission('cases.mailInbox.read', {
    description: 'The letters of the case mailbox that wait for a person, longest waiting first (E7 AC2).',
    roles: ['director', 'pm', 'ai_agent'],
  }),
  caseLetters: permission('cases.caseMail.read', {
    description: 'The letters of one case with sender and text, oldest first; never shown to a client (E7).',
    roles: ['director', 'pm', 'rnd', 'ai_agent'],
  }),
  mailFile: permission('cases.mailFile.read', {
    description:
      'Open a file that came with a letter (D-95); never shown to a client or a partner. Engineers: only files of letters that are in a case.',
    roles: ['director', 'pm', 'rnd', 'ai_agent'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
