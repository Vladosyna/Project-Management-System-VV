-- Reverts 0056_add_checklist_setup_by_scope. Fails while such a proposal, an added item or a client-wide setting exists:
-- they are business records and are never deleted.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM form_field WHERE client_id IS NOT NULL) THEN
    RAISE EXCEPTION 'form_field holds items added for a client';
  END IF;
END $$;
ALTER TABLE form_field_override DROP CONSTRAINT form_field_override_scope;
ALTER TABLE form_field_override ALTER COLUMN country_code SET NOT NULL;
ALTER TABLE form_field DROP CONSTRAINT form_field_scope, DROP CONSTRAINT form_field_site,
  DROP COLUMN site_id, DROP COLUMN country_code, DROP COLUMN client_id;
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create', 'tickets.platform.linkTicket'));
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_source_kind_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_source_kind_check
  CHECK (source_kind IN ('mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file'));
