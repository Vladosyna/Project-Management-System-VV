-- Reverts 0078_shipment_device_without_store. Fails while a device without a store exists: nobody can say which store it was for.
ALTER TABLE shipment_item DROP CONSTRAINT shipment_item_store_or_device;
ALTER TABLE shipment_item ALTER COLUMN site_id SET NOT NULL;
