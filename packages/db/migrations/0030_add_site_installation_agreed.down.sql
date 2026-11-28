-- Reverts 0030_add_site_installation_agreed.
ALTER TABLE site DROP COLUMN installation_agreed_on;
