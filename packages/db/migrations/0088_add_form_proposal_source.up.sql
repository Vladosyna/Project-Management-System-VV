-- 0088_add_form_proposal_source — additive and reversible (ocs-db-migration); never edit once on main.
-- D-88: the central AI agent also reads a submitted Market Input form; a proposal says that it comes from one.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_source_kind_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_source_kind_check
  CHECK (source_kind IN ('mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file', 'chat', 'form'));
