-- 0103_handover_off_client — additive and reversible (ocs-db-migration); never edit once on main.
-- D-105 (Vlad, 2 Jan 2027): the handover may be off for a client in every country. Such a row has no country; it also holds
-- for countries that come later. The policies and grants of 0055 hold.
ALTER TABLE handover_off ALTER COLUMN country_code DROP NOT NULL;
DROP INDEX handover_off_active;
CREATE UNIQUE INDEX handover_off_active ON handover_off (client_id, coalesce(country_code, '')) WHERE archived_at IS NULL;
