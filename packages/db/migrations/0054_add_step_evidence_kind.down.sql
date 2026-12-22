-- Reverts 0054_add_step_evidence_kind.
ALTER TABLE site_step DROP CONSTRAINT site_step_kind_needs_evidence;
ALTER TABLE site_step DROP COLUMN evidence_kind;
