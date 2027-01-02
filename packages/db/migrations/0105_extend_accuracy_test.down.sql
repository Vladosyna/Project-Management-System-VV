-- Reverts 0105_extend_accuracy_test. Passages become people in, and a point without a serial number keeps its name there.
DROP TABLE accuracy_point_out;
UPDATE accuracy_test SET metric = 'people_in' WHERE metric = 'traffic';
UPDATE accuracy_test SET sn = place WHERE sn IS NULL;
DELETE FROM accuracy_threshold WHERE metric = 'traffic';
ALTER TABLE accuracy_test
  DROP CONSTRAINT accuracy_test_named,
  DROP COLUMN classes, DROP COLUMN adds, DROP COLUMN low_traffic, DROP COLUMN level, DROP COLUMN place,
  ALTER COLUMN sn SET NOT NULL,
  DROP CONSTRAINT accuracy_test_metric_check,
  ADD CONSTRAINT accuracy_test_metric_check
    CHECK (metric IN ('people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'));
ALTER TABLE accuracy_threshold
  DROP CONSTRAINT accuracy_threshold_metric_check,
  ADD CONSTRAINT accuracy_threshold_metric_check
    CHECK (metric IN ('people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'));
