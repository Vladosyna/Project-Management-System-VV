-- 0054_add_step_evidence_kind — additive and reversible (ocs-db-migration); never edit once on main.
-- D-70: where the proof of a step is — an e-mail, a file, or another record. RLS of the table is unchanged (0018).
-- Steps recorded before keep no kind.
ALTER TABLE site_step ADD COLUMN evidence_kind text CHECK (evidence_kind IN ('email', 'file', 'record'));
ALTER TABLE site_step ADD CONSTRAINT site_step_kind_needs_evidence CHECK (evidence_kind IS NULL OR evidence IS NOT NULL);
