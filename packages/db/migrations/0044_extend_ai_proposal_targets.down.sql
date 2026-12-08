-- Reverts 0044_extend_ai_proposal_targets. Fails while a proposal for a new target exists: decided proposals are history.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create'));
