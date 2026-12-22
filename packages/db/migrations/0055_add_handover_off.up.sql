-- 0055_add_handover_off — additive and reversible (ocs-db-migration); never edit once on main.
-- D-71: the handover (SOP-DEL-01) is switched off for one client's whole market. A row says it is off; switching it on
-- again archives the row, so who, when and why stay. Internal only.
CREATE TABLE handover_off (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL REFERENCES client (id),
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  reason       text NOT NULL CHECK (btrim(reason) <> ''),
  set_by       uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
CREATE UNIQUE INDEX handover_off_active ON handover_off (client_id, country_code) WHERE archived_at IS NULL;
ALTER TABLE handover_off ENABLE ROW LEVEL SECURITY;
CREATE POLICY handover_off_internal ON handover_off FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive with archived_at (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON handover_off TO ocs_app;
