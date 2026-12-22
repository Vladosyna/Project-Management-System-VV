-- 0051_add_action_next_step — additive and reversible (ocs-db-migration); never edit once on main.
-- D-69 (2): the next step of a store is one of its open actions, chosen by a person: it has an owner and a date already.
-- At most one per store. RLS of the table is unchanged (0011).
ALTER TABLE action ADD COLUMN is_next_step boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX action_next_step ON action (site_id)
  WHERE is_next_step AND archived_at IS NULL AND status IN ('open', 'in_progress');
