-- 0069_add_calibration — additive and reversible (ocs-db-migration); never edit once on main.
-- R3, R10, R11 (domain/rules.md), D-34 C2: a store's calibration, from the request to the client, through the hours the
-- client opens access, to the day it is done. One running calibration per store. Internal only.
CREATE TABLE calibration (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL,
  site_id       uuid NOT NULL,
  requested_on  date NOT NULL,
  request_ref   text NOT NULL CHECK (btrim(request_ref) <> ''),
  requested_by  uuid NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- When the client's access opens and ends; never a password or a link (rule 6).
  access_from   timestamptz,
  access_until  timestamptz,
  done_on       date CHECK (done_on >= requested_on),
  result        text,
  done_by       uuid,
  archived_at   timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((access_from IS NULL) = (access_until IS NULL)),
  CHECK (access_until > access_from),
  CHECK (done_on IS NULL OR (access_from IS NOT NULL AND done_by IS NOT NULL AND btrim(result) <> ''))
);
CREATE UNIQUE INDEX calibration_running ON calibration (site_id) WHERE done_on IS NULL AND archived_at IS NULL;
ALTER TABLE calibration ENABLE ROW LEVEL SECURITY;
CREATE POLICY calibration_internal ON calibration FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON calibration TO ocs_app;
