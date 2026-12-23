-- 0076_open_ai_proposal_targets — reversible (ocs-db-migration); never edit once on main.
-- Vlad, 23 Dec: an AI agent may propose what the forms do; a person accepts it (D-07, D-58). Which commands may be
-- proposed is the list in packages/core/work/proposal-targets.ts, the only place that can run one. The database keeps the
-- shape of a command name, so a new form does not need a migration each time.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_target_command_check;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_target_command_check
  CHECK (target_command ~ '^[a-z][A-Za-z]*\.[a-z][A-Za-z]*\.[a-z][A-Za-z]*$');
