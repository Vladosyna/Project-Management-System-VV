-- 0075_add_cpu_code — additive and reversible (ocs-db-migration); never edit once on main.
-- D-77: the QR code on a device holds its CPU number, not the serial number of the camera; two lists of the factory. A
-- shipment keeps what was scanned, and the serial number is linked once the list that pairs the two is loaded.
ALTER TABLE shipment_item ADD COLUMN cpu_code text CHECK (btrim(cpu_code) <> '' AND length(cpu_code) <= 500);
CREATE UNIQUE INDEX shipment_item_cpu ON shipment_item (upper(cpu_code)) WHERE archived_at IS NULL AND cpu_code IS NOT NULL;
-- The MAC address the factory list gives, so a shipment can say which devices have none yet.
ALTER TABLE device_code ADD COLUMN mac text CHECK (mac ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$');
