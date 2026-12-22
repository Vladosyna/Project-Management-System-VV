-- 0052_add_ticket_link_proposal_target — additive and reversible (ocs-db-migration); never edit once on main.
-- D-65 (2): an AI agent may propose which store a platform ticket is about; a person accepts it (D-05, D-58).
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create', 'tickets.platform.linkTicket'));
