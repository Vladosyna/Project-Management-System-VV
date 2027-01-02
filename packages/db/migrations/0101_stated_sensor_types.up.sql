-- 0101_stated_sensor_types — additive and reversible (ocs-db-migration); never edit once on main.
-- D-85: with the number of sensors a source may state which ones: [{"type": "G6-W", "count": 3}]. Null: it does not say.
ALTER TABLE store_fact ADD COLUMN sensors jsonb
  CHECK (sensors IS NULL OR (fact = 'sensor_count' AND jsonb_typeof(sensors) = 'array'));
-- The same source read again for the types is another statement.
DROP INDEX store_fact_open;
CREATE UNIQUE INDEX store_fact_open ON store_fact (site_id, fact, value, source_ref, coalesce(sensors, 'null'::jsonb))
  WHERE settled_at IS NULL;
