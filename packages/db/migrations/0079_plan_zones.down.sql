-- Reverts 0079_plan_zones. Fails while a planned zone without a platform reference exists.
ALTER TABLE site_installation_point DROP CONSTRAINT site_installation_point_zone;
ALTER TABLE site_installation_point DROP COLUMN zone_id;
DROP INDEX zone_planned_name;
ALTER TABLE zone ALTER COLUMN platform_ref SET NOT NULL;
