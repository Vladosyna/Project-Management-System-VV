-- 0104_add_warranty_term — additive and reversible (ocs-db-migration); never edit once on main.
-- D-107 (SOP-DEL-01 A5): how long the warranty of a client's stores runs and from which day, for one country or, with no
-- country, for every country of the client. New terms archive the earlier row. Internal only.
CREATE TABLE warranty_term (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL REFERENCES client (id),
  country_code text CHECK (country_code ~ '^[A-Z]{2}$'),
  months       integer NOT NULL CHECK (months BETWEEN 1 AND 240),
  starts_at    text NOT NULL CHECK (starts_at IN ('delivered', 'installed', 'accepted')),
  reference    text NOT NULL CHECK (btrim(reference) <> ''),
  set_by       uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
CREATE UNIQUE INDEX warranty_term_active ON warranty_term (client_id, coalesce(country_code, '')) WHERE archived_at IS NULL;
ALTER TABLE warranty_term ENABLE ROW LEVEL SECURITY;
CREATE POLICY warranty_term_internal ON warranty_term FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive with archived_at (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON warranty_term TO ocs_app;
