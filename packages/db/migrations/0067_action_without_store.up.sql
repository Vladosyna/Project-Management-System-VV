-- 0067_action_without_store — additive and reversible (ocs-db-migration); never edit once on main.
-- R45 (I6, D-58): an alert may be about a client and not about one store (a role in the client's system that ends). Every
-- other action still names its store, as in 0011.
ALTER TABLE action DROP CONSTRAINT action_linked;
ALTER TABLE action ADD CONSTRAINT action_linked CHECK (site_id IS NOT NULL OR source_kind = 'alert');
