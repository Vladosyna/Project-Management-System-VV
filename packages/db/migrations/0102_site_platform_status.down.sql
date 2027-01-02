-- Reverts 0102_site_platform_status. The next reading of the platform fills the column again.
ALTER TABLE site DROP COLUMN platform_status;
