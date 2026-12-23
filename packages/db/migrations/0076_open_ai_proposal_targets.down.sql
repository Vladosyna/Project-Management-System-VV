-- Reverts 0076_open_ai_proposal_targets. Fails while a proposal for another command exists: decided proposals are history.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create', 'tickets.platform.linkTicket', 'forms.field.setUp', 'forms.field.add'));
