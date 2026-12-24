-- Reverts 0088_add_form_proposal_source. Fails while such a proposal exists: it is a business record, never deleted.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_source_kind_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_source_kind_check
  CHECK (source_kind IN ('mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file', 'chat'));
