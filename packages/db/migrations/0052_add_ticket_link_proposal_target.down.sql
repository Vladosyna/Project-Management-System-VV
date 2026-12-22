-- Reverts 0052_add_ticket_link_proposal_target. Fails while such a proposal exists: decided proposals are history.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create'));
