-- 0044_extend_ai_proposal_targets — additive and reversible (ocs-db-migration); never edit once on main.
-- Vlad, 8 Dec: on a store's Devices tab an AI agent proposes devices, known firmware problems, the installation plan and
-- installer jobs; a person accepts each one there or on My desk (D-58, trust level 1). Extends the allowed targets only.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create'));
