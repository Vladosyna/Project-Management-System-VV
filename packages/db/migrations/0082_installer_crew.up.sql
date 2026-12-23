-- 0082_installer_crew — additive and reversible (ocs-db-migration); never edit once on main.
-- PC AC2 (D-50): the people an installer sends to one job; a person at Vionvision confirms them. The installer sends the whole
-- list each time: the newest counts, so a changed crew is confirmed anew. Personal data: internal and the own company only.
CREATE TABLE installer_crew (
  id             uuid PRIMARY KEY,
  job_id         uuid NOT NULL REFERENCES installer_job (id),
  client_id      uuid NOT NULL REFERENCES client (id),
  -- [{firstName, lastName, phone, vehicle}] — validated by the command (zod); at least one person.
  members        jsonb NOT NULL CHECK (jsonb_typeof(members) = 'array' AND jsonb_array_length(members) BETWEEN 1 AND 20),
  created_by     uuid NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  outcome        text CHECK (outcome IN ('confirmed', 'refused')),
  settled_by     uuid,
  settled_at     timestamptz,
  settled_reason text CHECK (length(settled_reason) <= 500),
  CHECK ((outcome IS NULL) = (settled_at IS NULL) AND (outcome IS NULL) = (settled_by IS NULL)),
  CHECK (outcome IS DISTINCT FROM 'refused' OR settled_reason IS NOT NULL)
);
CREATE INDEX installer_crew_job ON installer_crew (job_id, created_at DESC);

-- The client of an own job whose visit is still ahead; null otherwise. For the row and the audit, never for the answer.
CREATE FUNCTION app.partner_job_client(job uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.client_id FROM installer_job j
    WHERE j.id = job AND j.id IN (SELECT o.id FROM app.partner_jobs() o WHERE o.status IN ('approved', 'scheduled'))
$$;
REVOKE ALL ON FUNCTION app.partner_job_client(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.partner_job_client(uuid) TO ocs_app;

ALTER TABLE installer_crew ENABLE ROW LEVEL SECURITY;
CREATE POLICY installer_crew_internal ON installer_crew FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY installer_crew_partner_read ON installer_crew FOR SELECT TO ocs_app
  USING (job_id IN (SELECT j.id FROM app.partner_jobs() j));
CREATE POLICY installer_crew_partner_add ON installer_crew FOR INSERT TO ocs_app
  WITH CHECK (created_by = app.actor_id() AND outcome IS NULL AND client_id = app.partner_job_client(job_id));
GRANT SELECT, INSERT ON installer_crew TO ocs_app;
GRANT UPDATE (outcome, settled_by, settled_at, settled_reason) ON installer_crew TO ocs_app;
