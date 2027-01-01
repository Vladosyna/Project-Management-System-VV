-- Reverts 0097_add_installer_page.
DROP FUNCTION app.partner_firewall(uuid);
DROP FUNCTION app.partner_store_page(uuid);
DROP TABLE installer_page;
