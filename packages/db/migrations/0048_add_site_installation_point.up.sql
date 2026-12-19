CREATE TABLE site_installation_point (
  id uuid PRIMARY KEY,
  site_id uuid NOT NULL,
  client_id uuid NOT NULL,
  revision uuid NOT NULL,
  point_code text NOT NULL,
  location text,
  model text NOT NULL CHECK (model IN ('G6', 'G6S', 'G6W')),
  network_mode text CHECK (network_mode IN ('dhcp', 'static', 'reservation')),
  planned_ip text,
  planned_port text,
  notes text,
  actual_sn text,
  actual_ip text,
  actual_port text,
  archived_at timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);

CREATE UNIQUE INDEX site_installation_point_code
  ON site_installation_point (site_id, lower(point_code)) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX site_installation_point_sn
  ON site_installation_point (site_id, lower(actual_sn)) WHERE archived_at IS NULL AND actual_sn IS NOT NULL;

ALTER TABLE site_installation_point ENABLE ROW LEVEL SECURITY;
CREATE POLICY site_installation_point_internal ON site_installation_point FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT, UPDATE ON site_installation_point TO ocs_app;
