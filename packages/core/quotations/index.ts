// quotations — Client quotations: settings per client × country, model prices, drafts by the time standard (D-40, E15)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { quotationsPermissions } from './permissions.ts';
export { saveConfig } from './commands/save-config.ts';
export { savePrice } from './commands/save-price.ts';
export { draftQuotation } from './commands/draft-quotation.ts';
export { archiveQuotation } from './commands/archive-quotation.ts';
export { markSent } from './commands/mark-sent.ts';
export { storesOfQuotations } from './repository.ts';
/** R12 (installers): the sensors of each store's active proposal. */
export { designSensors, plannedLines } from './queries/design-sensors.ts';
export { quotationSettings } from './queries/quotation-settings.ts';
export { ProposalPointsExceeded, saveProposal } from './commands/save-proposal.ts';
export { recordedPlan } from './recorded-plan.ts';
export { siteProposal } from './queries/site-proposal.ts';
export { quotationList } from './queries/quotation-list.ts';
export { quotationDocument } from './queries/quotation-document.ts';
export { storeAmounts } from './queries/store-amounts.ts';
export { saveSitePricing } from './commands/save-site-pricing.ts';
/** D-60: the codes an installation plan and an installer's stock (D-59) are counted in. */
export { CATALOGUE_CODES, catalogueItem } from './rules/catalogue.config.ts';
export { SENSOR_TYPES, statedSensors, type StatedSensors } from './rules/stated-sensors.ts';
export { plannedItems } from './planned-items.ts';
/** R41 (D-62): a client PO exceeded by its stores' calculated or quoted amounts. */
export { poOverrun } from './rules/po-overrun.ts';
export { poOverrunRule } from './rules/po-overrun.config.ts';
export { proposedSensorModels } from './rules/plan.ts';
