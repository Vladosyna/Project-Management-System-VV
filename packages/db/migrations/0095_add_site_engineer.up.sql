-- 0095_add_site_engineer — additive and reversible (ocs-db-migration); never edit once on main.
-- D-98 (Vlad, 25 Dec): the engineer of a store; the clients that approve every calibration themselves; the calibration of a
-- large site part by part. No new table: the policies and grants of site, client and calibration hold.
-- Looks after the devices and the calibration of the store. Who named whom and when is in the audit log.
ALTER TABLE site ADD COLUMN engineer_id uuid;
CREATE INDEX site_engineer ON site (engineer_id) WHERE engineer_id IS NOT NULL;

-- True: this client approves a calibration in its own system and opens access for some hours. Otherwise no approval is asked.
ALTER TABLE client ADD COLUMN calibration_approval boolean NOT NULL DEFAULT false;

-- A large site (a mall) is calibrated one shop or area after another, as they open.
ALTER TABLE calibration
  ADD COLUMN part text CHECK (length(btrim(part)) BETWEEN 1 AND 120),
  -- With the last one done: true while other parts of the site still have to follow.
  ADD COLUMN more_to_come boolean NOT NULL DEFAULT false,
  -- The access hours belong to clients that approve; the command checks who needs them (0069 asked for them always).
  DROP CONSTRAINT calibration_check3,
  ADD CONSTRAINT calibration_done CHECK (done_on IS NULL OR (done_by IS NOT NULL AND btrim(result) <> '')),
  ADD CONSTRAINT calibration_more CHECK (NOT more_to_come OR (part IS NOT NULL AND done_on IS NOT NULL));
-- One running calibration per store, and per part of a large site.
DROP INDEX calibration_running;
CREATE UNIQUE INDEX calibration_running ON calibration (site_id, lower(btrim(coalesce(part, ''))))
  WHERE done_on IS NULL AND archived_at IS NULL;
