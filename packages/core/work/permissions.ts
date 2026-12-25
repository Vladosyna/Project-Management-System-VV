// work permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const workPermissions = {
  createAction: permission('work.action.create', {
    description: 'Create an action with one owner and a due date (SOP-DEL-03)',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor'],
  }),
  completeAction: permission('work.action.complete', {
    description: 'Mark an action done (its owner, or a director or PM)',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor'],
  }),
  setNextStep: permission('work.action.setNextStep', {
    description: "Choose which open action is a store's next step (D-69)",
    roles: ['director', 'pm'],
  }),
  openActions: permission('work.action.list', {
    description: 'See open actions by project or owner',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  addComment: permission('work.comment.add', {
    description: 'Comment on a project, @mentioning staff (E5 AC2)',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor', 'finance'],
  }),
  commentToAction: permission('work.comment.toAction', {
    description: 'Turn a comment into an action with an owner and a due date (E5 AC2)',
    roles: ['director', 'pm'],
  }),
  recordVisit: permission('work.visit.record', {
    description: 'Record a site visit and its action items the same day (SOP-DEL-03 §5.1)',
    roles: ['director', 'pm', 'rnd'],
  }),
  projectFeed: permission('work.feed.list', {
    description: "A project's feed, source on every item (E5 AC4); clients: own client-visible items only",
    roles: [
      'director',
      'pm',
      'sales',
      'rnd',
      'finance',
      'management',
      'sponsor',
      'admin',
      'client',
      'ai_agent',
    ],
  }),
  staffList: permission('work.staff.list', {
    description: 'See active staff to @mention or assign (E5 AC2)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  raiseAlert: permission('work.alert.raise', {
    description:
      "Raise an automatic alert (e.g. R15 device offline) as an internal action owned by the project's PM or a named owner (system only)",
    roles: ['system'],
  }),
  resolveAlert: permission('work.alert.resolve', {
    description: 'Withdraw the open actions of alerts that cleared, e.g. a device back online (system only)',
    roles: ['system'],
  }),
  openDecision: permission('work.decision.open', {
    description:
      'Ask for a decision (I12, D-58): the question, its options, who decides and by when; for the company, a client or a store. Internal.',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance'],
  }),
  decide: permission('work.decision.decide', {
    description:
      'Answer a decision request: one of its options or another answer, with the reason (I12). Only the person it was put to; never an AI agent.',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  withdrawDecision: permission('work.decision.withdraw', {
    description:
      'Withdraw a decision request that is no longer needed, with a reason: who asked, or a director (I12).',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance'],
  }),
  decisions: permission('work.decision.list', {
    description:
      'Decision requests: open ones by due date with the overdue marked, then the decided ones (I12). Staff only.',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  flagLeaver: permission('work.leaver.flag', {
    description:
      'Flag a staff member as leaving (D-34 C8): the leaving date, the successor and a handover note. R26 and R33 read the flag; a mistaken flag is withdrawn, never deleted.',
    roles: ['director'],
  }),
  withdrawLeaver: permission('work.leaver.withdraw', {
    description:
      'Withdraw a leaving flag set by mistake (D-34 C8); what was already moved to the successor stays there.',
    roles: ['director'],
  }),
  leavers: permission('work.leavers.read', {
    description:
      'The people flagged as leaving: date, successor, handover note and how many actions, stores, cases and work items they still own (D-34 C8, E13 AC3).',
    roles: ['director'],
  }),
  leaverItems: permission('work.leaverItems.read', {
    description:
      'For the hourly alert run: the open actions, cases and work items still owned by a person flagged as leaving, per store (R33, D-34 C8).',
    roles: ['system'],
  }),
  transferOwner: permission('work.owner.transfer', {
    description:
      'Move everything a leaver owns to the successor in one audited step (D-34 C8): their open actions, the active sites where they are the PM, and their open cases and work items (E13 AC3), with the handover note.',
    roles: ['director'],
  }),
  saveNote: permission('work.note.save', {
    description:
      'Add or edit a project note (D-57 (2)): current information on a project, every save kept and shown in the feed; internal unless marked for the client.',
    roles: ['director', 'pm', 'sales', 'sponsor'],
  }),
  archiveNote: permission('work.note.archive', {
    description: 'Archive a project note (D-57 (2)); its history stays for staff.',
    roles: ['director', 'pm', 'sales', 'sponsor'],
  }),
  projectNotes: permission('work.projectNotes.read', {
    description:
      "A project's notes block with each note's history (D-57 (2)); clients: notes marked for them only, no history",
    roles: [
      'director',
      'pm',
      'sales',
      'rnd',
      'finance',
      'management',
      'sponsor',
      'admin',
      'client',
      'ai_agent',
    ],
  }),
  hideFeedItem: permission('work.feedItem.hide', {
    description:
      'Hide a feed item from the client (D-57 (3)): the client sees the project feed; staff can hide any client-visible item.',
    roles: ['director', 'pm', 'sales', 'sponsor'],
  }),
  unhideFeedItem: permission('work.feedItem.unhide', {
    description: 'Show a hidden feed item to the client again (D-57 (3)); the hide is kept in the history.',
    roles: ['director', 'pm', 'sales', 'sponsor'],
  }),
  companyFeed: permission('work.companyFeed.read', {
    description:
      "A company's feed (D-57 (1)): the latest updates of all its projects, by country; clients: own company, client-visible items only",
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'client'],
  }),
  createProposal: permission('work.proposal.create', {
    description:
      'Propose a record for a person to accept (D-58): an AI agent names its source; nothing is live until accepted',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor', 'ai_agent'],
  }),
  decideProposal: permission('work.proposal.decide', {
    description:
      'Accept, edit then accept, or reject an open proposal; accepting runs its command as you, with your permissions',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor'],
  }),
  openProposals: permission('work.proposal.list', {
    description:
      'See the open proposals of a store or of all stores, or those decided in the last seven days (D-58, D-69)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  confirmations: permission('work.confirmation.list', {
    description:
      'List the records waiting for a person to confirm, with their client and store, or those decided in the last seven days; each kind only for roles that may confirm it (issue 295, D-69)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  assignPm: permission('work.site.assignPm', {
    description:
      'Name the project manager of a store (active staff, not leaving; ids from work.staff.list), or null to leave it without one',
    roles: ['director'],
  }),
  openFields: permission('work.openFields.read', {
    description:
      "What is not filled in, for one store or a client's market, in one call: the empty questions of its forms and the records it lacks (plan, dates, steps, PO, quotation, invoice, DPIA, installer quote, shipment, devices) or that wait for a person to confirm, each with its format, whether it is required, the tool that takes it and the proposals that already wait. Read it before you go through a letter or a file.",
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  search: permission('work.search.run', {
    description:
      'Search device SN / MAC and PO / invoice references from the top bar; each kind only for roles that may read it',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  assignPmBulk: permission('work.site.assignPmBulk', {
    description:
      'Name one project manager for many stores at once (active staff, not leaving); stores that have a PM are skipped unless replace is true',
    roles: ['director'],
  }),
  setExtraPm: permission('work.site.setExtraPm', {
    description:
      'Add a project manager beside the main one of one or many stores, or take them off (on: false); they get the same reminders and read the restricted notes (D-89)',
    roles: ['director'],
  }),
  assignEngineer: permission('work.site.assignEngineer', {
    description:
      'Name the engineer of one or many stores: calibration, devices and data (active staff, not leaving; ids from work.staff.list), or null to take them off; stores that have another engineer are skipped unless replace is true (D-98)',
    roles: ['director'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
