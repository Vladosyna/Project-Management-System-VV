-- 0036_add_action_cancelled_at — additive and reversible (ocs-db-migration); never edit once on main.
-- E5 AC4 (Vlad, 29 Nov): when an alert action is withdrawn (the condition cleared), record the time, so the project
-- feed can show "alert cleared" in order. Older cancelled rows keep NULL (time unknown); new ones always get it.
ALTER TABLE action ADD COLUMN cancelled_at timestamptz;
ALTER TABLE action ADD CONSTRAINT action_cancelled_at_status CHECK (cancelled_at IS NULL OR status = 'cancelled');
