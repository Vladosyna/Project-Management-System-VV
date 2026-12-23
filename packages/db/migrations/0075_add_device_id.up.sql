-- 0075_add_device_id — additive and reversible (ocs-db-migration); never edit once on main.
-- D-77: the QR code on a device holds the serial number of the camera; the platform knows the same device by its device ID
-- (XXXX-XXXX-XXXX-XXXX). A shipment keeps both: the device ID is linked once the list that pairs the two is loaded.
ALTER TABLE shipment_item ADD COLUMN device_id text CHECK (btrim(device_id) <> '' AND length(device_id) <= 100);
CREATE UNIQUE INDEX shipment_item_device_id ON shipment_item (upper(device_id)) WHERE archived_at IS NULL AND device_id IS NOT NULL;
-- The MAC address the factory list gives, so a shipment can say which devices have none yet.
ALTER TABLE device_code ADD COLUMN mac text CHECK (mac ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$');
COMMENT ON COLUMN device_code.label_code IS 'D-77: the device ID of the platform';
