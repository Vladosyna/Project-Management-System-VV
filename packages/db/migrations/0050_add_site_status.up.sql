-- 0050_add_site_status — additive and reversible (ocs-db-migration); never edit once on main.
-- D-69 (3): a store is open, on hold or closed; the last two need a reason. Nothing is deleted: the store keeps every
-- record and leaves the counts, alerts and schedule until it is open again. RLS of the table is unchanged (0004).
ALTER TABLE site ADD COLUMN status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'on_hold', 'closed'));
ALTER TABLE site ADD COLUMN status_reason text;
ALTER TABLE site ADD COLUMN status_since date;
ALTER TABLE site ADD CONSTRAINT site_status_reason CHECK (
  (status = 'open' AND status_reason IS NULL) OR
  (status <> 'open' AND btrim(status_reason) <> '' AND status_reason IS NOT NULL AND status_since IS NOT NULL)
);
