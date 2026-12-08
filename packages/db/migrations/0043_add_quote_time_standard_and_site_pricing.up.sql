-- 0043_add_quote_time_standard_and_site_pricing — additive and reversible (ocs-db-migration); never edit once on main.
-- D-63 (Vlad, 8 Dec): every client prices differently. (1) The installation time standard becomes part of the client ×
-- country quotation settings — hours per sensor for partial and full installation, fixed hours per store, and the models
-- counted as sensors — with today's values (D-40, D-42) as defaults, edited like prices (web or AI, audited).
-- (2) A store may carry its own pricing: an hourly rate, hours, and devices — planned, or as installed for billing after
-- installation — each change with a reason; versions archived, never deleted. Internal only.
ALTER TABLE client_quote_config
  ADD COLUMN hours_per_sensor_partial numeric(4, 1) NOT NULL DEFAULT 1 CHECK (hours_per_sensor_partial >= 0),
  ADD COLUMN hours_per_sensor_full    numeric(4, 1) NOT NULL DEFAULT 2 CHECK (hours_per_sensor_full >= 0),
  ADD COLUMN hours_per_store          numeric(4, 1) NOT NULL DEFAULT 2 CHECK (hours_per_store >= 0),
  ADD COLUMN counted_models           jsonb NOT NULL
    DEFAULT '["G6", "G6S", "G6H", "G6 WiFi", "G6S WiFi", "B1"]'::jsonb
    CHECK (jsonb_typeof(counted_models) = 'array');

CREATE TABLE site_pricing (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL REFERENCES client (id),
  site_id     uuid NOT NULL REFERENCES site (id),
  -- planned: before installation; actual: as installed, for billing after installation.
  basis       text NOT NULL CHECK (basis IN ('planned', 'actual')),
  hourly_rate numeric(14, 2) CHECK (hourly_rate IS NULL OR hourly_rate > 0),
  hours       numeric(8, 1) CHECK (hours IS NULL OR hours >= 0),
  -- Model × count; null: the store's installation plan.
  devices     jsonb CHECK (devices IS NULL OR jsonb_typeof(devices) = 'array'),
  reason      text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  created_by  uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE UNIQUE INDEX site_pricing_active ON site_pricing (site_id) WHERE archived_at IS NULL;

ALTER TABLE site_pricing ENABLE ROW LEVEL SECURITY;
CREATE POLICY site_pricing_internal ON site_pricing FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive with archived_at (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON site_pricing TO ocs_app;
