-- Reverts 0075_add_device_id.
COMMENT ON COLUMN device_code.label_code IS NULL;
ALTER TABLE device_code DROP COLUMN mac;
ALTER TABLE shipment_item DROP COLUMN device_id;
