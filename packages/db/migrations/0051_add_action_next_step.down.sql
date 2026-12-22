-- 0051_add_action_next_step — down. The actions stay; only the choice is lost (it is in the audit log).
DROP INDEX action_next_step;
ALTER TABLE action DROP COLUMN is_next_step;
