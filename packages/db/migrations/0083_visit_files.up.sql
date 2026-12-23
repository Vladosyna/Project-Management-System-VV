-- 0083_visit_files — additive and reversible (ocs-db-migration); never edit once on main.
-- PC AC4 (D-46): an installer sends photos and papers of the visit of its own job. They wait for a person's confirmation, and
-- the installer sees only what its own company sent for the job, never the files of staff or of the market.
ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN (
  'site_proposal', 'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other',
  'installer_document', 'device_record', 'installer_job'));
ALTER TABLE stored_file DROP CONSTRAINT stored_file_uploaded_via_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_uploaded_via_check CHECK (uploaded_via IN (
  'web', 'ai', 'market_link', 'mail', 'dingtalk_audit', 'partner'));
CREATE INDEX stored_file_installer_job ON stored_file (owner_id) WHERE owner_type = 'installer_job';

-- Where a file of an own job belongs. For the row and the audit, never for the answer.
CREATE FUNCTION app.partner_job_place(job uuid) RETURNS TABLE (site_id uuid, client_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.site_id, j.client_id FROM installer_job j
    WHERE j.id = job AND j.id IN (
      SELECT o.id FROM app.partner_jobs() o WHERE o.status IN ('approved', 'scheduled', 'done', 'attended_not_ready'))
$$;
REVOKE ALL ON FUNCTION app.partner_job_place(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.partner_job_place(uuid) TO ocs_app;

CREATE POLICY stored_file_partner_read ON stored_file FOR SELECT TO ocs_app
  USING (uploaded_via = 'partner' AND owner_type = 'installer_job'
         AND owner_id IN (SELECT j.id FROM app.partner_jobs() j));
CREATE POLICY stored_file_partner_insert ON stored_file FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'partner' AND uploaded_via = 'partner' AND uploaded_by = app.actor_id()
              AND owner_type = 'installer_job' AND confirmed_at IS NULL AND archived_at IS NULL
              AND object_key IS NOT NULL AND dingtalk_dentry_id IS NULL AND dingtalk_url IS NULL
              AND (site_id, client_id) IN (SELECT p.site_id, p.client_id FROM app.partner_job_place(owner_id) p));
-- A file sent by mistake is taken back (archived, never deleted) until a person has confirmed it.
CREATE POLICY stored_file_partner_archive ON stored_file FOR UPDATE TO ocs_app
  USING (app.actor_kind() = 'partner' AND uploaded_via = 'partner' AND confirmed_at IS NULL AND archived_at IS NULL
         AND owner_type = 'installer_job' AND owner_id IN (SELECT j.id FROM app.partner_jobs() j))
  WITH CHECK (app.actor_kind() = 'partner' AND confirmed_at IS NULL AND archived_at IS NOT NULL);
