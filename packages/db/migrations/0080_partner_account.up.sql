-- 0080_partner_account — additive and reversible (ocs-db-migration); never edit once on main.
-- PC AC1/AC3 (D-10, D-83): a person of an installer company has an own account, tied to the company by its invitation. The
-- database works the company out from the account on every statement, so an ended account stops at once.
ALTER TABLE auth.invitation ADD COLUMN partner_id uuid REFERENCES partner (id);
ALTER TABLE auth.invitation ADD CONSTRAINT invitation_partner CHECK (partner_id IS NULL OR kind = 'partner');

CREATE TABLE partner_user (
  user_id     uuid PRIMARY KEY REFERENCES auth."user" (id),
  partner_id  uuid NOT NULL REFERENCES partner (id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_user_partner ON partner_user (partner_id);
ALTER TABLE partner_user ENABLE ROW LEVEL SECURITY;
CREATE POLICY partner_user_internal ON partner_user FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No UPDATE and no DELETE: an account stays with its company; its access is ended instead (ADR-002 §5).
GRANT SELECT, INSERT ON partner_user TO ocs_app;

-- The company of the signed-in installer; null for every other actor and once the account or the company is archived.
-- SECURITY DEFINER: an installer reads neither the companies nor the accounts.
CREATE FUNCTION app.partner_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT p.partner_id
    FROM partner_user p JOIN auth."user" u ON u.id = p.user_id JOIN partner c ON c.id = p.partner_id
    WHERE app.actor_kind() = 'partner' AND p.user_id = app.actor_id()
      AND u."archivedAt" IS NULL AND c.archived_at IS NULL
$$;
-- Its own jobs, once it was chosen or was sent the statement of work: the store and the dates, no client, price or note.
-- The tables themselves stay closed to an installer.
CREATE FUNCTION app.partner_jobs() RETURNS TABLE (
    id uuid, site_id uuid, project_id text, site_name text, city_name text, country_code text, scope text,
    sensor_count integer, sow_version text, sow_sent_on date, scheduled_on date, status text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.id, j.site_id, s.project_id, s.name, s.city_name, s.country_code, j.scope,
           j.sensor_count, j.sow_version, j.sow_sent_on, j.scheduled_on, j.status
    FROM installer_job j JOIN site s ON s.id = j.site_id
    WHERE j.partner_id = app.partner_id() AND j.archived_at IS NULL AND s.archived_at IS NULL
      AND (j.sow_sent_on IS NOT NULL OR j.status IN ('approved', 'scheduled', 'done', 'attended_not_ready'))
$$;
REVOKE ALL ON FUNCTION app.partner_id(), app.partner_jobs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.partner_id(), app.partner_jobs() TO ocs_app;
