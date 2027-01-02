-- Reverts 0101_stated_sensor_types. Statements that differ only in their types would break the old index: the reference of
-- the one with the types then says so.
DROP INDEX store_fact_open;
UPDATE store_fact SET source_ref = left(source_ref, 440) || ' (types) ' || id
  WHERE sensors IS NOT NULL AND settled_at IS NULL;
ALTER TABLE store_fact DROP COLUMN sensors;
CREATE UNIQUE INDEX store_fact_open ON store_fact (site_id, fact, value, source_ref) WHERE settled_at IS NULL;
