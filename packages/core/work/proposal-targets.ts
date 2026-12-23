// D-58 option (b) + Vlad, 8 Dec: the commands an open proposal may run once a person accepts it. Each one keeps its own
// input schema, rules and permission; the proposal only stores the input and runs it later, as the deciding person.
import { addCaseComment, openCase } from '../cases/index.ts';
import { linkSites } from '../commercial/index.ts';
import { recordFirmwareIssue, registerDevice } from '../devices/index.ts';
import { addField, setUpField } from '../forms/index.ts';
import { createJob } from '../installers/index.ts';
import { saveProposal } from '../quotations/index.ts';
import { linkTicket } from '../tickets/index.ts';
import { createAction } from './commands/create-action.ts';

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
} as const;

export type ProposalTarget = keyof typeof proposalTargets;
export const isProposalTarget = (command: string): command is ProposalTarget =>
  Object.hasOwn(proposalTargets, command);
export const PROPOSAL_TARGETS = Object.keys(proposalTargets) as [ProposalTarget, ...ProposalTarget[]];
