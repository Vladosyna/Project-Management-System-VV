-- 0084_add_store_fact — additive and reversible (ocs-db-migration); never edit once on main.
-- D-85: one fact of a store as a source states it (sensors, installation date), beside the value OCS uses. While a
-- stated value differs the fact is "to confirm"; a person settles which one is valid and every statement stays. Internal only.
CREATE TABLE store_fact (
  id             uuid PRIMARY KEY,
  client_id      uuid NOT NULL,
  site_id        uuid NOT NULL,
  fact           text NOT NULL CHECK (fact IN ('sensor_count', 'installation_date')),
  value          text NOT NULL CHECK (length(btrim(value)) BETWEEN 1 AND 200),
  -- Where it is stated: a kind, which one, and its day.
  source_kind    text NOT NULL CHECK (source_kind IN ('email', 'file', 'record', 'person')),
  source_ref     text NOT NULL CHECK (length(btrim(source_ref)) BETWEEN 1 AND 500),
  stated_on      date NOT NULL,
  recorded_by    uuid NOT NULL,
  recorded_via   text NOT NULL CHECK (recorded_via IN ('web', 'ai')),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  -- The value a person found valid, and the one OCS used at that moment (null: it had none).
  settled_value  text CHECK (length(btrim(settled_value)) BETWEEN 1 AND 200),
  used_value     text,
  settled_by     uuid,
  settled_at     timestamptz,
  settle_reason  text CHECK (length(btrim(settle_reason)) BETWEEN 1 AND 500),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  -- Settled: value, who, when and why together; open: none of them.
  CHECK (num_nulls(settled_value, settled_by, settled_at, settle_reason) IN (0, 4)),
  CHECK (used_value IS NULL OR settled_value IS NOT NULL)
);
CREATE INDEX store_fact_site ON store_fact (site_id, fact);
-- The same statement is kept once while it is open.
CREATE UNIQUE INDEX store_fact_open ON store_fact (site_id, fact, value, source_ref) WHERE settled_at IS NULL;

ALTER TABLE store_fact ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_fact_internal ON store_fact FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- What a source said is never changed and never deleted; an update only settles it.
GRANT SELECT, INSERT ON store_fact TO ocs_app;
GRANT UPDATE (settled_value, used_value, settled_by, settled_at, settle_reason) ON store_fact TO ocs_app;
