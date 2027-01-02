// D-58 option (b) + Vlad, 8 Dec: the commands an open proposal may run once a person accepts it. Each one keeps its own
// input schema, rules and permission; the proposal only stores the input and runs it later, as the deciding person.
import { addCaseComment, openCase, setCaseStatus } from '../cases/index.ts';
import {
  confirmCountry,
  confirmRecord,
  linkSites,
  requestPoException,
  setWarranty,
  unlinkSite,
} from '../commercial/index.ts';
import { importDevices, recordFirmwareIssue, registerDevice } from '../devices/index.ts';
import { addField, addFormComment, createTemplate, setUpField } from '../forms/index.ts';
import {
  checkSupplierInvoice,
  confirmDocument,
  confirmQuote,
  confirmSupplierInvoice,
  createJob,
  recordApproval,
  recordChange,
  requestSupplierPayment,
} from '../installers/index.ts';
import { setHandoverNeeded } from '../intake/index.ts';
import { saveArticle } from '../knowledge/index.ts';
import { correctStep, recordStep } from '../lifecycle/index.ts';
import { setSiteStatus } from '../org/index.ts';
import { markSent, saveProposal } from '../quotations/index.ts';
import { confirmArrival, confirmShipment, importDeviceCodes, recordMovement } from '../shipments/index.ts';
import { linkTicket } from '../tickets/index.ts';
import { completeAction } from './commands/complete-action.ts';
import { createAction } from './commands/create-action.ts';
import { flagLeaver } from './commands/flag-leaver.ts';
import { hideFeedItem } from './commands/hide-feed-item.ts';
import { saveNote } from './commands/save-note.ts';
import { transferOwner } from './commands/transfer-owner.ts';

export const proposalTargets = {
  'cases.case.open': openCase,
  'cases.caseComment.add': addCaseComment,
  'work.action.create': createAction,
  'devices.device.register': registerDevice,
  'devices.firmwareIssue.record': recordFirmwareIssue,
  'quotations.proposal.save': saveProposal,
  'installers.job.create': createJob,
  'tickets.platform.linkTicket': linkTicket,
  'forms.field.setUp': setUpField,
  'forms.field.add': addField,
  'commercial.record.linkSites': linkSites,
  'commercial.record.unlinkSite': unlinkSite,
  'commercial.poException.request': requestPoException,
  'quotations.quotation.markSent': markSent,
  'installers.change.record': recordChange,
  'installers.approval.record': recordApproval,
  'installers.supplierInvoice.check': checkSupplierInvoice,
  'installers.supplierInvoice.requestPayment': requestSupplierPayment,
  'devices.device.import': importDevices,
  'shipments.shipment.confirmArrival': confirmArrival,
  'shipments.device.recordMovement': recordMovement,
  'work.note.save': saveNote,
  'forms.comment.add': addFormComment,
  'work.feedItem.hide': hideFeedItem,
  'shipments.deviceCode.import': importDeviceCodes,
  'forms.template.create': createTemplate,
  'intake.handover.setNeeded': setHandoverNeeded,
  'commercial.warranty.set': setWarranty,
  'work.leaver.flag': flagLeaver,
  'work.owner.transfer': transferOwner,
  'org.site.setStatus': setSiteStatus,
  'lifecycle.step.record': recordStep,
  'lifecycle.step.correct': correctStep,
  'cases.caseStatus.set': setCaseStatus,
  'work.action.complete': completeAction,
  'commercial.record.confirm': confirmRecord,
  'commercial.country.confirm': confirmCountry,
  'installers.quote.confirm': confirmQuote,
  'installers.supplierInvoice.confirm': confirmSupplierInvoice,
  'installers.document.confirm': confirmDocument,
  'shipments.shipment.confirm': confirmShipment,
  'knowledge.article.save': saveArticle,
} as const;

export type ProposalTarget = keyof typeof proposalTargets;
/** D-94: a person confirms the record; an agent may say that it is right, and what shows it. */
const CONFIRMATIONS = [
  'commercial.record.confirm',
  'commercial.country.confirm',
  'installers.quote.confirm',
  'installers.supplierInvoice.confirm',
  'installers.document.confirm',
  'shipments.shipment.confirm',
] as const satisfies readonly ProposalTarget[];
/** Tried out when proposed (rehearse-proposal.ts): their rules refuse at once what no person could accept. */
export const REHEARSED: ReadonlySet<ProposalTarget> = new Set([
  ...CONFIRMATIONS,
  'commercial.record.unlinkSite',
  'commercial.poException.request',
  'quotations.quotation.markSent',
  'installers.change.record',
  'installers.approval.record',
  'installers.supplierInvoice.check',
  'installers.supplierInvoice.requestPayment',
  'devices.device.import',
  'shipments.shipment.confirmArrival',
  'shipments.device.recordMovement',
  'work.note.save',
  'forms.comment.add',
  'work.feedItem.hide',
  'shipments.deviceCode.import',
  'forms.template.create',
  'intake.handover.setNeeded',
  'commercial.warranty.set',
  'work.leaver.flag',
  'work.owner.transfer',
  'org.site.setStatus',
  'lifecycle.step.record',
  'lifecycle.step.correct',
  'cases.caseStatus.set',
  'work.action.complete',
  'knowledge.article.save',
]);
/** D-79, D-90, R48: tried out as the agent, so what only a person may say (a reason to go on) is never proposed. */
export const REHEARSED_AS_AGENT: ReadonlySet<ProposalTarget> = new Set(['lifecycle.step.record']);
/** About no single store: a client named in the input, or none. Every other proposal stands on a store. */
export const WITHOUT_STORE: ReadonlySet<ProposalTarget> = new Set([
  'commercial.country.confirm',
  'installers.quote.confirm',
  'installers.document.confirm',
  'shipments.shipment.confirm',
  'shipments.deviceCode.import',
  'forms.template.create',
  'intake.handover.setNeeded',
  'commercial.warranty.set',
  'work.leaver.flag',
  'work.owner.transfer',
  'knowledge.article.save',
]);
/**
 * D-88, D-91, D-94: what the central AI agent may propose beside the records it enters as proposals (commercial, quotes, invoices,
 * shipments, form answers). Who owns the work, approvals, payments and what the client sees in the feed stay with people
 * and their own agents.
 */
export const CENTRAL_AGENT_TARGETS: ReadonlySet<ProposalTarget> = new Set([
  ...CONFIRMATIONS,
  'cases.case.open',
  'cases.caseComment.add',
  'tickets.platform.linkTicket',
  'commercial.record.linkSites',
  'installers.change.record',
  'installers.supplierInvoice.check',
  'devices.device.register',
  'devices.device.import',
  'shipments.shipment.confirmArrival',
  'quotations.proposal.save',
  'forms.field.setUp',
  'forms.field.add',
  'forms.comment.add',
  'work.action.create',
  'work.note.save',
  'org.site.setStatus',
  'lifecycle.step.record',
  'cases.caseStatus.set',
  'work.action.complete',
]);
export const isProposalTarget = (command: string): command is ProposalTarget =>
  Object.hasOwn(proposalTargets, command);
export const PROPOSAL_TARGETS = Object.keys(proposalTargets) as [ProposalTarget, ...ProposalTarget[]];
