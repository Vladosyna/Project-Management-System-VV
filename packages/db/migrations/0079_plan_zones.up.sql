-- 0079_plan_zones — reversible (ocs-db-migration); never edit once on main.
-- D-82: a mall is one project; its stores, areas and entrances are zones. A zone can be planned by hand before the platform
-- knows it (no platform_ref yet), and an installation point names the zone it is in. RLS of both tables is unchanged.
ALTER TABLE zone ALTER COLUMN platform_ref DROP NOT NULL;
CREATE UNIQUE INDEX zone_planned_name ON zone (site_id, kind, lower(btrim(name)))
  WHERE archived_at IS NULL AND platform_ref IS NULL;
ALTER TABLE site_installation_point ADD COLUMN zone_id uuid;
ALTER TABLE site_installation_point ADD CONSTRAINT site_installation_point_zone
  FOREIGN KEY (zone_id, site_id) REFERENCES zone (id, site_id);
