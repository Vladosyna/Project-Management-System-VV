// forms permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const formsPermissions = {
  createTemplate: permission('forms.template.create', {
    description:
      "Create a Market Input form template (D-37, MI-1): name, version, scope (base, or a client's, optionally a programme or country, as gate templates D-32) and its fields (section, labels EN/中文, type, required/optional/conditional, who answers, options, guidance, due offset). A new version never rewrites answers already given.",
    roles: ['director', 'sponsor'],
  }),
  openRequest: permission('forms.request.open', {
    description:
      "Open a store's Market Input form request (D-37, MI-1) on a template version that applies to the store's client, with an optional due date; one active request per store and form, whatever the version.",
    roles: ['director', 'pm'],
  }),
  saveAnswers: permission('forms.answer.save', {
    description:
      "Save answers on a store's Market Input form (D-37 §1): each changed field's current answer is superseded, then the new one inserted; the old one is kept. A submitted form becomes changed, review needed.",
    roles: ['director', 'pm'],
  }),
  requestForm: permission('forms.request.read', {
    description:
      "A store's Market Input form for staff (D-37, MI-1): every field with its current answer, whether it applies (a conditional field applies when the earlier field has the named answer), the missing required ones first, and progress as x of y required answered.",
    roles: ['director', 'pm', 'management', 'sponsor', 'ai_agent'],
  }),
  siteForms: permission('forms.siteForms.read', {
    description:
      "A store's Market Input forms for staff (D-37, MI-2): its active requests (template, version, status, due date) and the active templates that apply to the store and have no active request yet, so a PM can open one.",
    roles: ['director', 'pm', 'management', 'sponsor', 'ai_agent'],
  }),
  proposeAnswers: permission('forms.answer.propose', {
    description:
      "An AI agent proposes answers on a store's Market Input form from a source message (D-56 (2), D-37 channel 3): each one is stored as a proposal, never as the current answer, until a person decides it. A person saves answers directly instead.",
    roles: ['director', 'pm', 'ai_agent'],
  }),
  openProposals: permission('forms.openProposals.read', {
    description:
      "AI agents' open proposed answers on a store's Market Input form, for a person to accept or reject (D-56 (2), MI-3): each with its field, the proposed value, the current answer, the agent, the source message and when; in the form's field order.",
    roles: ['director', 'pm', 'management', 'sponsor', 'ai_agent'],
  }),
  decideProposal: permission('forms.proposal.decide', {
    description:
      "A person accepts or rejects an AI agent's proposed answer (D-56 (2)): accepting makes it the current answer (the old one is superseded and kept); rejecting needs a reason. A decided proposal stays as history and is never decided again.",
    roles: ['director', 'pm'],
  }),
  setUpField: permission('forms.field.setUp', {
    description:
      "Switch a form field or checklist item off or on, or make it required or optional, for one store, the client's market or the whole client (D-37 decision 4, D-70, D-72); a person only, with a reason. The template and the answers stay as they are.",
    roles: ['director', 'sponsor'],
  }),
  addField: permission('forms.field.add', {
    description:
      "Add a checklist item to a form for one store, the client's market or the whole client (D-72); a person only, with a reason. An AI agent proposes it instead (work.proposal.create).",
    roles: ['director', 'sponsor'],
  }),
  createMarketLink: permission('forms.marketLink.create', {
    description:
      "Issue the link through which one client's market (country) will fill its forms (D-37, MI-5), with its last day and the client's e-mail domains whose people may sign in (D-99); one link per market. The token is shown once and a person sends it. A person only.",
    roles: ['director', 'pm'],
  }),
  revokeMarketLink: permission('forms.marketLink.revoke', {
    description: "Revoke a market's link at once, for good, with a reason (D-37, MI-5). A person only.",
    roles: ['director', 'pm'],
  }),
  marketLinks: permission('forms.marketLinks.read', {
    description:
      "See a client's market links: country, state, who issued them and until when; never the token (D-37, MI-5)",
    roles: ['director', 'pm', 'sponsor'],
  }),
  requestMarketCode: permission('forms.marketCode.request', {
    description:
      'Create the one-time code e-mailed to a person who opened a market link (D-37, D-73, MI-5); the system only, with limits per person and per link.',
    roles: ['system'],
  }),
  confirmMarketCode: permission('forms.marketCode.confirm', {
    description:
      "Check a person's one-time code and start their session on a market link (D-37, MI-5); the system only, a few guesses per code.",
    roles: ['system'],
  }),
  marketActor: permission('forms.marketSession.read', {
    description: 'Find the person behind a market session (D-37, MI-5); the system only.',
    roles: ['system'],
  }),
  marketForms: permission('forms.market.read', {
    description:
      "The market's own page (D-37, MI-5): the stores of its link with the questions it answers, their answers and what is missing; nothing internal.",
    roles: ['market'],
  }),
  saveMarketAnswers: permission('forms.marketAnswer.save', {
    description:
      'Save answers through a market link under the person\'s own name (D-37, MI-5); "later, does not block" waits for the PM (D-70).',
    roles: ['market'],
  }),
  addMarketFile: permission('forms.marketFile.add', {
    description:
      "Send a photo or file for a question of the store's form through a market link, under the person's own name (D-37, MI-5); it waits for Vionvision to confirm it (D-46).",
    roles: ['market'],
  }),
  takeBackMarketFile: permission('forms.marketFile.takeBack', {
    description:
      'Take back a file sent through a market link by mistake, until Vionvision has confirmed it; archived, never deleted (MI-5).',
    roles: ['market'],
  }),
  submitMarketForm: permission('forms.market.submit', {
    description:
      "Submit a store's form through a market link once every required question is answered (D-37, MI-6); the answers are frozen as a revision.",
    roles: ['market'],
  }),
  addMarketComment: permission('forms.marketComment.add', {
    description: "Comment under a question of the store's form through a market link (D-37, MI-5).",
    roles: ['market'],
  }),
  addFormComment: permission('forms.comment.add', {
    description:
      "Comment to the market under a question of a store's form (D-37, MI-5); the market reads it on its page, OCS sends nothing. A person only.",
    roles: ['director', 'pm'],
  }),
  reviewRequest: permission('forms.request.review', {
    description:
      'Accept a form the market submitted, or return it with what to fix under each question (D-37, MI-6). A person only.',
    roles: ['director', 'pm'],
  }),
  proposeStore: permission('forms.marketStore.propose', {
    description:
      "Propose a store that is missing from the market's list, through a market link (D-37, MI-5); a person at Vionvision creates it.",
    roles: ['market'],
  }),
  storeProposals: permission('forms.storeProposals.read', {
    description: 'See the stores markets proposed that wait for a decision, with who proposed them (MI-5)',
    roles: ['director', 'pm'],
  }),
  decideStore: permission('forms.storeProposal.decide', {
    description:
      'Create the store a market proposed, with its Project ID, or refuse it with a reason the market reads (D-37, MI-5: "the PM accepts"). A person only.',
    roles: ['director', 'pm'],
  }),
  revisionFile: permission('forms.revision.read', {
    description:
      "Read one submission of a store's form as it was frozen, for a file for the client's record (D-37, MI-6): the market's questions only, nothing internal. A person gives it to the client, OCS sends nothing.",
    roles: ['director', 'pm', 'sponsor'],
  }),
  marketWorkbook: permission('forms.marketWorkbook.read', {
    description:
      "Read what a client's market has submitted, one row per store, for a workbook for the client's record (MI-6): the market's questions only, nothing internal. A person gives it to the client, OCS sends nothing.",
    roles: ['director', 'pm', 'sponsor'],
  }),
  compareWorkbook: permission('forms.marketWorkbook.compare', {
    description:
      'Compare a workbook a market returned with the forms of its stores (MI-6, E10): what would change per store and what cannot be read. Stores nothing.',
    roles: ['director', 'pm'],
  }),
  saveWorkbook: permission('forms.marketWorkbook.save', {
    description:
      "Save on one store's form the answers a person chose from a workbook the market returned (MI-6): kept as from an Excel file, the old answers stay in the history. A person only.",
    roles: ['director', 'pm'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
