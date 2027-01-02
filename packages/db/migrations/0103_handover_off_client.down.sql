-- Reverts 0103_handover_off_client. A row without a country becomes one row for each country the client has stores in, where
-- none is active yet: the handover stays off for the stores it was off for.
DROP INDEX handover_off_active;
CREATE UNIQUE INDEX handover_off_active ON handover_off (client_id, country_code) WHERE archived_at IS NULL;
INSERT INTO handover_off (id, client_id, country_code, reason, set_by, created_at, archived_at)
  SELECT gen_random_uuid(), o.client_id, s.country_code, o.reason, o.set_by, o.created_at, o.archived_at
  FROM handover_off o JOIN (SELECT DISTINCT client_id, country_code FROM site) s ON s.client_id = o.client_id
  WHERE o.country_code IS NULL
  ON CONFLICT DO NOTHING;
DELETE FROM handover_off WHERE country_code IS NULL;
ALTER TABLE handover_off ALTER COLUMN country_code SET NOT NULL;
