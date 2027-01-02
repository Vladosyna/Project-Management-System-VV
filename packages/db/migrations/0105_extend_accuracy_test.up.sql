-- 0105_extend_accuracy_test — additive and reversible (ocs-db-migration); never edit once on main.
-- D-108: an accuracy test as the client's report shows it: all passages of a counting point (in and out), named as on the test
-- sheet, with its level (L1 video, L2 twenty people, LD gender and age), the counts per class, and whether traffic was low. A point may be
-- tested several times: the last test counts, or is summed with those before it (`adds`).
ALTER TABLE accuracy_test DROP CONSTRAINT accuracy_test_metric_check;
ALTER TABLE accuracy_test ADD CONSTRAINT accuracy_test_metric_check
  CHECK (metric IN ('traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'));
ALTER TABLE accuracy_threshold DROP CONSTRAINT accuracy_threshold_metric_check;
ALTER TABLE accuracy_threshold ADD CONSTRAINT accuracy_threshold_metric_check
  CHECK (metric IN ('traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'));
ALTER TABLE accuracy_test
  ALTER COLUMN sn DROP NOT NULL,
  ADD COLUMN place text CHECK (btrim(place) <> ''),
  ADD COLUMN level text CHECK (level IN ('L1', 'L2', 'LD')),
  ADD COLUMN low_traffic boolean NOT NULL DEFAULT false,
  ADD COLUMN adds boolean NOT NULL DEFAULT false,
  ADD COLUMN classes jsonb CHECK (jsonb_typeof(classes) = 'array'),
  ADD CONSTRAINT accuracy_test_named CHECK (sn IS NOT NULL OR place IS NOT NULL);

-- A counting point that cannot be tested yet (store closed, sensor taken down), with the reason the client reads.
CREATE TABLE accuracy_point_out (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  site_id     uuid NOT NULL,
  place       text NOT NULL CHECK (btrim(place) <> ''),
  reason      text NOT NULL CHECK (btrim(reason) <> ''),
  recorded_by uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);
CREATE UNIQUE INDEX accuracy_point_out_active ON accuracy_point_out (site_id, lower(place)) WHERE archived_at IS NULL;
ALTER TABLE accuracy_point_out ENABLE ROW LEVEL SECURITY;
CREATE POLICY accuracy_point_out_internal ON accuracy_point_out FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON accuracy_point_out TO ocs_app;
