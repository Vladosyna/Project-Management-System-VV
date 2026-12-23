-- Reverts 0075_add_cpu_code.
ALTER TABLE device_code DROP COLUMN mac;
ALTER TABLE shipment_item DROP COLUMN cpu_code;
