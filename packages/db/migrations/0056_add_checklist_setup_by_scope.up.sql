-- 0056_add_checklist_setup_by_scope — additive and reversible (ocs-db-migration); never edit once on main.
-- D-72 (D-37 decision 4): an AI agent may propose how the checklists are set up; a director or the sponsor accepts it.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create', 'devices.device.register', 'devices.firmwareIssue.record', 'quotations.proposal.save', 'installers.job.create', 'tickets.platform.linkTicket', 'forms.field.setUp', 'forms.field.add'));
-- What a person asked the agent for in their chat is a source too.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_source_kind_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_source_kind_check
  CHECK (source_kind IN ('mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file', 'chat'));

-- An added item belongs to a template but shows only for its scope: a client, its market (country) or one store.
-- No client = the template's own field, as before.
ALTER TABLE form_field
  ADD COLUMN client_id    uuid REFERENCES client (id),
  ADD COLUMN country_code text CHECK (country_code ~ '^[A-Z]{2}$'),
  ADD COLUMN site_id      uuid,
  ADD CONSTRAINT form_field_site FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  ADD CONSTRAINT form_field_scope
    CHECK ((country_code IS NULL OR client_id IS NOT NULL) AND (site_id IS NULL OR country_code IS NOT NULL));

-- A setting may cover all of a client's countries: no country, and then no store either.
ALTER TABLE form_field_override ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE form_field_override
  ADD CONSTRAINT form_field_override_scope CHECK (site_id IS NULL OR country_code IS NOT NULL);
