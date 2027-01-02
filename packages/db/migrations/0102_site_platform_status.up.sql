-- 0102_site_platform_status — additive and reversible (ocs-db-migration); never edit once on main.
-- R58 (Vlad, 2 Jan 2027): what the device platform says of the store (plazaStatus), at its last reading. Null: not linked, or
-- the platform does not say. Never the store's own status (D-69): a person decides that. No new table: the policies and
-- grants of site hold.
ALTER TABLE site ADD COLUMN platform_status text CHECK (platform_status IN ('open', 'closed', 'pending'));
