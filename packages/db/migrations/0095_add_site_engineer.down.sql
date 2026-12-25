-- Reverts 0095_add_site_engineer. Refused while a site has two calibrations running: end or withdraw all but one first.
DROP INDEX calibration_running;
CREATE UNIQUE INDEX calibration_running ON calibration (site_id) WHERE done_on IS NULL AND archived_at IS NULL;
-- NOT VALID: calibrations recorded without access hours stay as they are (never delete), new ones need them again.
ALTER TABLE calibration
  DROP CONSTRAINT calibration_more,
  DROP CONSTRAINT calibration_done,
  ADD CONSTRAINT calibration_check3
    CHECK (done_on IS NULL OR (access_from IS NOT NULL AND done_by IS NOT NULL AND btrim(result) <> '')) NOT VALID,
  DROP COLUMN more_to_come,
  DROP COLUMN part;
ALTER TABLE client DROP COLUMN calibration_approval;
DROP INDEX site_engineer;
ALTER TABLE site DROP COLUMN engineer_id;
