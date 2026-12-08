-- Reverts 0043_add_quote_time_standard_and_site_pricing.
DROP TABLE site_pricing;
ALTER TABLE client_quote_config
  DROP COLUMN counted_models,
  DROP COLUMN hours_per_store,
  DROP COLUMN hours_per_sensor_full,
  DROP COLUMN hours_per_sensor_partial;
