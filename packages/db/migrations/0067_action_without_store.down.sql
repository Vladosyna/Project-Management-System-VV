-- Reverts 0067_action_without_store. Alerts about a client stay as they are (NOT VALID): nothing is deleted.
ALTER TABLE action DROP CONSTRAINT action_linked;
ALTER TABLE action ADD CONSTRAINT action_linked CHECK (num_nonnulls(site_id) >= 1) NOT VALID;
