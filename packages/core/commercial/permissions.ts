// commercial permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const commercialPermissions = {
  proposeRecord: permission('commercial.record.propose', {
    description:
      'Record a quotation we issued to the client (client_quote, status issued), a client PO, DPIA status, client invoice or price-list price on a site; amounts in the original currency and EUR; a quotation, PO or invoice may cover one part of the work (hardware or installation, D-45). From an AI agent it stays a proposal until a PM confirms it.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'ai_agent'],
  }),
  confirmRecord: permission('commercial.record.confirm', {
    description:
      'Confirm a commercial record an AI agent proposed (a person only, never an agent): money data is applied only when confirmed.',
    roles: ['director', 'pm', 'finance'],
  }),
  siteCommercial: permission('commercial.site.read', {
    description:
      'The commercial records of one site (client quotation, PO, DPIA, invoice, price list): confirmed and proposed, with amounts in original currency and EUR.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  archiveRecord: permission('commercial.record.archive', {
    description: 'Archive a wrong or replaced commercial record of a site, with a reason; never deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  gaps: permission('commercial.gaps.read', {
    description:
      'For the hourly alert run: every active site with its commercial gaps — installed without a confirmed PO (R14) or without an approved DPIA (R24), without an owner (R26), accepted 5 working days ago without a confirmed client invoice (R5), an approved installer cost above the client price (R27), and more than one open client PO (R13). A batch PO or invoice counts for every store linked to it (D-45).',
    roles: ['system'],
  }),
  portfolio: permission('commercial.portfolio.read', {
    description:
      'Commercial status of every site the actor may see: client quotations, client PO, DPIA, invoices, price list in EUR, and AI proposals waiting for confirmation.',
    roles: ['director', 'pm', 'finance', 'sponsor', 'management', 'ai_agent'],
  }),
  proposeCountry: permission('commercial.country.propose', {
    description:
      "Record a client's DPIA or LPA for a whole country (D-45): it covers every store of that client there. Replaces the previous one, which is archived. From an AI agent it stays a proposal until a person confirms it, and never replaces a confirmed approval.",
    roles: ['director', 'pm', 'finance', 'sponsor', 'ai_agent'],
  }),
  confirmCountry: permission('commercial.country.confirm', {
    description: 'Confirm a country DPIA or LPA an AI agent proposed (a person only, never an agent).',
    roles: ['director', 'pm', 'finance'],
  }),
  rejectCountry: permission('commercial.country.reject', {
    description:
      'Refuse a country DPIA or LPA an AI agent proposed, with a reason: it is archived and the record before it is in force again. An AI agent never does; nothing is deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  weeklyChanges: permission('commercial.weeklyChanges.read', {
    description:
      "Friday weekly report per client (E11 AC1, D-44): the client's commercial records (quotation, PO, invoice, DPIA, price list) added, confirmed or archived in one week",
    roles: ['director', 'pm', 'finance', 'management', 'sponsor'],
  }),
  linkSites: permission('commercial.record.linkSites', {
    description:
      'Link further stores to a client quotation, PO or invoice that covers a batch (D-44, D-45): stores of the same client and country. A person links; an AI agent proposes it with work.proposal.create. A linked store counts the record for R5, R13 and R14.',
    roles: ['director', 'pm', 'finance'],
  }),
  unlinkSite: permission('commercial.record.unlinkSite', {
    description:
      'Take a store off a batch quotation, PO or invoice, with a reason; the link is archived, never deleted.',
    roles: ['director', 'pm', 'finance'],
  }),
  countryCompliance: permission('commercial.countryCompliance.read', {
    description:
      "A client's DPIA and LPA per country (D-45 (3)): whether the client agrees them per store or per country, and the active country records (status, reference, date, confirmed or AI proposal).",
    roles: ['director', 'pm', 'finance', 'management', 'sponsor', 'ai_agent'],
  }),
  requestPoException: permission('commercial.poException.request', {
    description:
      "I3: ask to go on under the client's letter of commitment until the PO is due (SOP-DEL-01 §8 C2).",
    roles: ['director', 'pm', 'sales'],
  }),
  approvePoException: permission('commercial.poException.approve', {
    description: 'I3: accept a letter of commitment instead of the client PO, in person (SOP-DEL-01 §8 C2).',
    roles: ['sponsor'],
  }),
  withdrawPoException: permission('commercial.poException.withdraw', {
    description: 'I3: withdraw a letter of commitment with the reason; it is archived, never deleted.',
    roles: ['director', 'pm', 'sponsor'],
  }),
  readPoException: permission('commercial.poException.read', {
    description:
      "I3: a store's letter of commitment, the day its PO is due and whether the sponsor accepted it.",
    roles: ['director', 'pm', 'sales', 'finance', 'management', 'sponsor', 'ai_agent'],
  }),
  setWarranty: permission('commercial.warranty.set', {
    description:
      'Record how long the warranty of a client runs and from which step, for every country or for one, with where it is stated (SOP-DEL-01 A5, D-107); an AI agent proposes it.',
    roles: ['director', 'pm', 'finance'],
  }),
  warranty: permission('commercial.warranty.read', {
    description: 'Whether a store is in warranty, until when and by which terms (SOP-DEL-01 A5, D-107).',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'ai_agent'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
