// installers permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const installersPermissions = {
  createJob: permission('installers.job.create', {
    description:
      "Create an installer job on a site: installer, scope (partial/full on-site), number of sensors, SOW version; the installer's real name stays internal.",
    roles: ['director', 'pm'],
  }),
  proposeQuote: permission('installers.quote.propose', {
    description:
      "Record an installer's price proposal for a job: line items per unit, hour, travel and extras, currency and EUR, validity and source (mail, PDF, Excel, WhatsApp). From an AI agent it stays a proposal until a PM confirms it.",
    roles: ['director', 'pm', 'finance', 'ai_agent'],
  }),
  siteJobs: permission('installers.site.read', {
    description:
      'Installer jobs of one site with their quotes (lines, original currency and EUR, confirmed or proposed) side by side for comparison.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  siteSheet: permission('installers.siteSheet.read', {
    description:
      "The site page of an installer's scope of work: the store, planned devices, site answers from the Market Input, readiness items and the job. No price, no installer name, no contact person. A person sends it.",
    roles: ['director', 'pm', 'finance', 'sponsor', 'management'],
  }),
  confirmQuote: permission('installers.quote.confirm', {
    description: 'Confirm an installer quote an AI agent proposed (a person only, never an agent).',
    roles: ['director', 'pm', 'finance'],
  }),
  rejectQuote: permission('installers.quote.reject', {
    description:
      'Refuse an installer quote an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  recordApproval: permission('installers.approval.record', {
    description:
      "Record the CEO's approval of the chosen installer quote with its reference (DingTalk OA or message). Needs two comparable confirmed quotes on the same SOW, or a reason for a single quote (P-11, P-12). A person only, never an AI agent.",
    roles: ['director', 'pm'],
  }),
  setJobStatus: permission('installers.job.setStatus', {
    description:
      'Move an installer job on: scheduled (with date), done, attended but site not ready, or cancelled, with an outcome note.',
    roles: ['director', 'pm'],
  }),
  partners: permission('installers.partners.read', {
    description:
      'Installer companies (partners) with their internal names and country, for choosing an installer on a job or quote. Staff only; never shown to clients.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  quoteChecks: permission('installers.quoteChecks.read', {
    description:
      'For the hourly alert run: every active site with an installer job, flagged when a confirmed quote of a job still being quoted is, per sensor, more than 20 % above the average of the other confirmed quotes of the same country and scope — labour or total (R29, D-44).',
    roles: ['system'],
  }),
  designChecks: permission('installers.designChecks.read', {
    description:
      'For the hourly alert run: every active site with an installer job, flagged when an open job counts a different number of sensors than the store’s current design (active proposal; CBox not counted) — R12.',
    roles: ['system'],
  }),
  recordSupplierInvoice: permission('installers.supplierInvoice.record', {
    description:
      "Record an installer's invoice for a job (E12 AC7): number, date, amount in its currency and in EUR with the rate. A person's entry is confirmed at once; an AI agent's waits for a person.",
    roles: ['director', 'pm', 'finance', 'ai_agent'],
  }),
  confirmSupplierInvoice: permission('installers.supplierInvoice.confirm', {
    description: 'Confirm an installer invoice an AI agent proposed (a person only, never an agent).',
    roles: ['director', 'pm', 'finance'],
  }),
  rejectSupplierInvoice: permission('installers.supplierInvoice.reject', {
    description:
      'Refuse an installer invoice an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  checkSupplierInvoice: permission('installers.supplierInvoice.check', {
    description:
      'Check an installer invoice (E12 AC7, P-05, P-07): checked when it matches the CEO-approved quote of the same installer and the visit is done; or disputed with a note.',
    roles: ['director', 'pm', 'finance'],
  }),
  requestSupplierPayment: permission('installers.supplierInvoice.requestPayment', {
    description:
      'Record the payment request of a checked installer invoice with its DingTalk OA reference (E12 AC7).',
    roles: ['director', 'pm', 'finance'],
  }),
  proposeDocument: permission('installers.document.propose', {
    description:
      "D-66: record an installer's quote or invoice for one market and several stores, line by line (per store or common); an AI agent's entry waits for a person.",
    roles: ['director', 'pm', 'finance', 'ai_agent'],
  }),
  confirmDocument: permission('installers.document.confirm', {
    description: 'D-66: confirm an installer quote or invoice an AI agent proposed (a person only).',
    roles: ['director', 'pm', 'finance'],
  }),
  rejectDocument: permission('installers.document.reject', {
    description:
      'D-66: refuse an installer quote or invoice over several stores an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  marketCosts: permission('installers.marketCosts.read', {
    description:
      "D-66: one market's installer quotes and invoices, and per store the quoted and invoiced share in EUR, the difference, the outcome and R42.",
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  recordStock: permission('installers.stock.record', {
    description:
      "D-59: record a movement of an installer's own stock: on its way, received, used for a store, or a count corrected with its reason. Append-only.",
    roles: ['director', 'pm'],
  }),
  stock: permission('installers.stock.read', {
    description: 'D-59: what each installer holds and has on its way, per item, and the latest entries.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  recordChange: permission('installers.change.record', {
    description:
      'I2: record work an installer bills outside its approved quote (extra day, extra visit, cancellation, scope), with the amount and the reason. A director decides who pays.',
    roles: ['director', 'pm', 'finance'],
  }),
  decideChange: permission('installers.change.decide', {
    description:
      'I2: approve a change with who pays (Vionvision, the client or the installer), or refuse it (a person only, never an agent).',
    roles: ['director', 'sponsor'],
  }),
  archiveChange: permission('installers.change.archive', {
    description: 'I2: take back a change nobody has decided yet, with the reason.',
    roles: ['director', 'pm', 'finance'],
  }),
  changes: permission('installers.changes.read', {
    description:
      "I2: a store's changes outside the installers' quotes, the decisions and the cost per payer.",
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  recordTerms: permission('installers.terms.record', {
    description:
      'I1: record the terms agreed with an installer (credit limit, payment days, advance, cancellation, standby), with the source; the terms before are archived.',
    roles: ['director', 'finance'],
  }),
  terms: permission('installers.terms.read', {
    description:
      "I1: each installer's terms and its open confirmed invoices against the credit limit and the payment days.",
    roles: ['director', 'pm', 'finance', 'sponsor', 'management'],
  }),
  partnerJobs: permission('installers.partnerJobs.read', {
    description:
      'An installer sees its own jobs: store, statement of work sent, date and status; no client, price or note, never the job of another company (PC AC1).',
    roles: ['partner'],
  }),
  partnerPoints: permission('installers.partnerPoints.read', {
    description: 'An installer sees the camera points of its own job and what became of its readings there.',
    roles: ['partner'],
  }),
  readPoint: permission('installers.point.read', {
    description:
      'An installer records the label of the camera it put at a point of its own job; nothing is installed until the PM confirms (D-81).',
    roles: ['partner'],
  }),
  nameCrew: permission('installers.crew.name', {
    description: 'An installer names the people it sends to its own job (PC AC2). A person only.',
    roles: ['partner'],
  }),
  partnerCrew: permission('installers.partnerCrew.read', {
    description: 'An installer sees the crew it named for its own job and whether it is confirmed.',
    roles: ['partner'],
  }),
  settleCrew: permission('installers.crew.settle', {
    description: 'Confirm the crew an installer named, or refuse it with a reason (D-50). A person only.',
    roles: ['director', 'pm'],
  }),
  recordCrew: permission('installers.crew.record', {
    description:
      'Write down the crew of a coming job as the installer gave it; it counts as confirmed (D-50, D-101). A person only.',
    roles: ['director', 'pm'],
  }),
  erasePassports: permission('installers.crew.erasePassports', {
    description: 'For the daily run: erase the passport numbers of crews a week after their visit (D-101).',
    roles: ['system'],
  }),
  siteCrews: permission('installers.siteCrews.read', {
    description:
      'See the crews named for the installer jobs of a store: names, phones, vehicles, passport numbers (D-101).',
    roles: ['director', 'pm'],
  }),
  partnerFiles: permission('installers.partnerFiles.read', {
    description: 'An installer sees the photos and papers its company sent for its own job (PC AC4).',
    roles: ['partner'],
  }),
  sendVisitFile: permission('installers.visitFile.send', {
    description: 'An installer sends a photo or paper of the visit; a person confirms it (D-46).',
    roles: ['partner'],
  }),
  takeBackVisitFile: permission('installers.visitFile.takeBack', {
    description: 'An installer takes back a file it sent, until it is confirmed.',
    roles: ['partner'],
  }),
  showStorePage: permission('installers.storePage.show', {
    description:
      'Show the site page of a store to its installer in the cabinet: devices, site answers, readiness items, firewall lines; no price, name or contact (E12 AC2). A person only.',
    roles: ['director', 'pm'],
  }),
  withdrawStorePage: permission('installers.storePage.withdraw', {
    description: 'Take the site page of a store back from its installer. A person only.',
    roles: ['director', 'pm'],
  }),
  partnerStore: permission('installers.partnerStore.read', {
    description:
      'An installer sees the site page of the store of its own job once a PM showed it, until the work is done (PC AC1).',
    roles: ['partner'],
  }),
  marketCrews: permission('installers.marketCrews.read', {
    description:
      "The client's market sees the confirmed people who come to its stores, until the visit is closed: names, mobile phone, vehicle; never the installer company (D-50).",
    roles: ['market'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
