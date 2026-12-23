-- 0075_add_device_code_mac — additive and reversible (ocs-db-migration); never edit once on main.
-- D-77: the MAC address the factory list gives with a serial number, so a shipment can say which devices have none yet.
ALTER TABLE device_code ADD COLUMN mac text CHECK (mac ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$');
