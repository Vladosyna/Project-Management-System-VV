-- D-67 proposal (review on #340): additive and reversible. Numbered sensor positions
-- belong to a proposal version. Installation movements supply the as-built link.
ALTER TABLE site_proposal ADD CONSTRAINT site_proposal_owner UNIQUE (id, site_id, client_id);

CREATE TABLE site_installation_point (
  id uuid PRIMARY KEY,
  site_id uuid NOT NULL,
  client_id uuid NOT NULL,
  proposal_id uuid NOT NULL,
  revision uuid NOT NULL,
  point_no integer NOT NULL CHECK (point_no >= 1),
  model text NOT NULL CHECK (btrim(model) <> ''),
  location text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (id, site_id, client_id),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  FOREIGN KEY (proposal_id, site_id, client_id) REFERENCES site_proposal (id, site_id, client_id)
);
CREATE UNIQUE INDEX site_installation_point_number
  ON site_installation_point (proposal_id, point_no) WHERE archived_at IS NULL;

ALTER TABLE site_installation_point ENABLE ROW LEVEL SECURITY;
CREATE POLICY site_installation_point_internal ON site_installation_point FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT, UPDATE ON site_installation_point TO ocs_app;

ALTER TABLE device_movement ADD COLUMN point_id uuid;
ALTER TABLE device_movement ADD CONSTRAINT device_movement_point_owner
  FOREIGN KEY (point_id, site_id, client_id) REFERENCES site_installation_point (id, site_id, client_id);
ALTER TABLE device_movement ADD CONSTRAINT device_movement_point_installation
  CHECK (point_id IS NULL OR (purpose = 'installation' AND site_id IS NOT NULL AND client_id IS NOT NULL));
CREATE INDEX device_movement_point ON device_movement (point_id, recorded_at DESC) WHERE point_id IS NOT NULL;
