// quotations permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const quotationsPermissions = {
  saveConfig: permission('quotations.config.save', {
    description:
      "Set a client's quotation settings for one country: currency, hourly rate, tax mode (reverse charge or DDP with local VAT), seller, buyer, bank details, terms and number prefix. Replaces the active settings. Finance may save a corrected version (D-51).",
    roles: ['director', 'sponsor', 'finance'],
  }),
  savePrice: permission('quotations.price.save', {
    description:
      "Set a sensor model's unit price for a client in one currency; replaces the active price. Finance may save a corrected price (D-51).",
    roles: ['director', 'sponsor', 'finance'],
  }),
  draftQuotation: permission('quotations.quotation.draft', {
    description:
      "Draft a client quotation for a batch of stores: sensors (model price × count) and installation (hours × rate) as separate lines; hours by the time standard (partial N + 2, full 2N + 2 per store), an override needs a reason; tax by the country's settings. A draft only; a person sends it.",
    roles: ['director', 'pm', 'sales'],
  }),
  markSent: permission('quotations.quotation.markSent', {
    description:
      'Record that a person sent the quotation to the client outside OCS (who and when). OCS never sends; an AI agent may not record it.',
    roles: ['director', 'pm', 'sales'],
  }),
  archiveQuotation: permission('quotations.quotation.archive', {
    description:
      'Archive a wrong quotation draft, with a reason; never one recorded as sent. Its number is not used again.',
    roles: ['director', 'pm', 'sales'],
  }),
  quotationSettings: permission('quotations.settings.read', {
    description:
      "A client's quotation settings (E15 AC1, D-40): the active settings per country (currency, hourly rate, tax mode and VAT, seller, buyer, bank, terms, number prefix) and the active model prices. Finance reads them to check invoices (D-51).",
    roles: ['director', 'sponsor', 'pm', 'sales', 'finance'],
  }),
  storeAmounts: permission('quotations.storeAmounts.read', {
    description:
      "D-62: for the stores a client PO covers, each store's amount by the client's price list and the time standard, and the sent quotations covering it, to compare with the PO. The system reads it for the hourly R41 check (PO exceeded).",
    roles: ['director', 'sponsor', 'pm', 'sales', 'finance', 'system', 'ai_agent'],
  }),
  saveSitePricing: permission('quotations.sitePricing.save', {
    description:
      "D-63: set a store's own pricing — hourly rate, hours, devices — planned, or as installed for billing after installation; a reason is required, the previous version is archived.",
    roles: ['director', 'sponsor', 'pm', 'finance'],
  }),
  saveProposal: permission('quotations.proposal.save', {
    description:
      "Record or revise a store's proposal (D-43): the planned devices (model × count) and the proposal reference. A revision becomes the new version; the previous one is archived, never deleted. The quotation draft reads the active version.",
    roles: ['director', 'pm', 'sales'],
  }),
  siteProposal: permission('quotations.proposal.read', {
    description:
      "A store's proposal (D-43): the active version's devices (model × count, sensors counted as in the time standard) and reference, and the earlier versions.",
    roles: ['director', 'pm', 'sales', 'finance', 'management', 'sponsor', 'ai_agent'],
  }),
  quotationList: permission('quotations.list.read', {
    description:
      'The client quotations drafted in OCS (E15): number, title, date, total, stores, draft or sent, who recorded it as sent and when. Internal only.',
    roles: ['director', 'sponsor', 'pm', 'sales', 'finance', 'ai_agent'],
  }),
  quotationDocument: permission('quotations.quotation.read', {
    description:
      'One client quotation as its document shows it (E15 AC3): seller, buyer, stores, lines, tax, total, terms, bank details; and, for staff only, the quoted hours against the time standard.',
    roles: ['director', 'sponsor', 'pm', 'sales', 'finance', 'ai_agent'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
