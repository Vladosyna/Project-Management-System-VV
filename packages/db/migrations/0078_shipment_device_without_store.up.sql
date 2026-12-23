-- 0078_shipment_device_without_store — reversible (ocs-db-migration); never edit once on main.
-- D-81: a device belongs to its shipment, which serves a list of stores; its store is known when it is installed there. A row
-- with a store and no code still names a store the shipment serves; a row without a store must name a device.
ALTER TABLE shipment_item ALTER COLUMN site_id DROP NOT NULL;
ALTER TABLE shipment_item ADD CONSTRAINT shipment_item_store_or_device
  CHECK (site_id IS NOT NULL OR num_nonnulls(sn, device_id) > 0);
