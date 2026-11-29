-- Reverts 0036_add_action_cancelled_at.
ALTER TABLE action DROP CONSTRAINT action_cancelled_at_status;
ALTER TABLE action DROP COLUMN cancelled_at;
