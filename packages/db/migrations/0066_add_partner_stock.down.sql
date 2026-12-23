-- Reverts 0066_add_partner_stock.
ALTER TABLE firmware_issue DROP COLUMN shipment_id, DROP COLUMN sn_prefix;
ALTER TABLE shipment DROP COLUMN purpose;
DROP TABLE partner_stock_entry;
