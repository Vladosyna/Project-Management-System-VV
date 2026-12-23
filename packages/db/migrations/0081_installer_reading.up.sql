-- 0081_installer_reading — additive and reversible (ocs-db-migration); never edit once on main.
-- PC (D-81, D-83; Vlad, 23 Dec): an installer reads the label of the camera it put at a point; the PM confirms, and only then is
-- the camera installed in OCS. The code is kept as read: what device it names is worked out when the PM confirms.
CREATE TABLE installer_reading (
  id             uuid PRIMARY KEY,
  job_id         uuid NOT NULL REFERENCES installer_job (id),
  point_id       uuid NOT NULL,
  site_id        uuid NOT NULL,
  client_id      uuid NOT NULL,
  code           text NOT NULL CHECK (btrim(code) <> '' AND length(code) <= 500),
  note           text CHECK (length(note) <= 500),
  created_by     uuid NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  outcome        text CHECK (outcome IN ('confirmed', 'refused')),
  settled_by     uuid,
  settled_at     timestamptz,
  settled_reason text CHECK (length(settled_reason) <= 500),
  FOREIGN KEY (point_id, site_id, client_id) REFERENCES site_installation_point (id, site_id, client_id),
  CHECK ((outcome IS NULL) = (settled_at IS NULL) AND (outcome IS NULL) = (settled_by IS NULL)),
  CHECK (outcome IS DISTINCT FROM 'refused' OR settled_reason IS NOT NULL)
);
CREATE INDEX installer_reading_point ON installer_reading (point_id, created_at DESC);
CREATE INDEX installer_reading_site ON installer_reading (site_id);

-- The points of the active proposal at the stores of the own jobs, while the work can still be done or reported.
CREATE FUNCTION app.partner_points() RETURNS TABLE (
    job_id uuid, point_id uuid, site_id uuid, client_id uuid, point_no integer, model text, location text, zone text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.id, p.id, p.site_id, p.client_id, p.point_no, p.model, p.location, z.name
    FROM app.partner_jobs() j
    JOIN site_proposal s ON s.site_id = j.site_id AND s.archived_at IS NULL
    JOIN site_installation_point p ON p.proposal_id = s.id AND p.archived_at IS NULL
    LEFT JOIN zone z ON z.id = p.zone_id
    WHERE j.status IN ('approved', 'scheduled', 'done')
$$;
REVOKE ALL ON FUNCTION app.partner_points() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.partner_points() TO ocs_app;

ALTER TABLE installer_reading ENABLE ROW LEVEL SECURITY;
CREATE POLICY installer_reading_internal ON installer_reading FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY installer_reading_partner_read ON installer_reading FOR SELECT TO ocs_app
  USING (job_id IN (SELECT j.id FROM app.partner_jobs() j));
CREATE POLICY installer_reading_partner_add ON installer_reading FOR INSERT TO ocs_app
  WITH CHECK (created_by = app.actor_id() AND outcome IS NULL
    AND (job_id, point_id) IN (SELECT p.job_id, p.point_id FROM app.partner_points() p));
-- A new reading of a point replaces the earlier one by its date; nothing is rewritten and nothing deleted.
GRANT SELECT, INSERT ON installer_reading TO ocs_app;
GRANT UPDATE (outcome, settled_by, settled_at, settled_reason) ON installer_reading TO ocs_app;
