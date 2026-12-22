-- 0061_add_market_files — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decision 1, D-46, 03-engineering-rules §7): the market sends photos and files for a question of its store's
-- form. The file names its question, waits for a person's confirmation (D-46 (2)), and the market sees only what came
-- through its link, never the files staff attached.
ALTER TABLE stored_file ADD COLUMN field_id uuid REFERENCES form_field (id);
ALTER TABLE stored_file ADD CONSTRAINT stored_file_field_of_form
  CHECK (field_id IS NULL OR (owner_type = 'form_request' AND owner_id IS NOT NULL));

CREATE POLICY stored_file_market_read ON stored_file FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND uploaded_via = 'market_link' AND owner_type = 'form_request'
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = owner_id)
         AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
CREATE POLICY stored_file_market_insert ON stored_file FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'market' AND uploaded_via = 'market_link' AND uploaded_by = app.actor_id()
              AND owner_type = 'form_request' AND confirmed_at IS NULL AND archived_at IS NULL
              AND object_key IS NOT NULL AND dingtalk_dentry_id IS NULL AND dingtalk_url IS NULL
              AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = owner_id AND r.site_id = stored_file.site_id)
              AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
-- A file sent by mistake is taken back (archived, never deleted) until a person has confirmed it.
CREATE POLICY stored_file_market_archive ON stored_file FOR UPDATE TO ocs_app
  USING (app.actor_kind() = 'market' AND uploaded_via = 'market_link' AND confirmed_at IS NULL AND archived_at IS NULL
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = owner_id)
         AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id))
  WITH CHECK (app.actor_kind() = 'market' AND confirmed_at IS NULL AND archived_at IS NOT NULL);
