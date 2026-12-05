-- 0041_add_ai_proposal — additive and reversible (ocs-db-migration); never edit once on main.
-- D-58, design note docs/ocs/design/audit-pass-proposals.md (option (b), approved by Vlad 5 Dec): one queue for an AI
-- agent's proposals whose target command would otherwise write a live record — a case, a case comment, an action
-- (decision requests, I12, later). Trust level 1: nothing is live until a person accepts it; accepting re-runs the target
-- command as that person. Every proposal names its source; the same source proposing the same thing twice is one
-- proposal. Internal only. Decided proposals stay as history: their accept-without-edit rate decides promotions (08).
CREATE TABLE ai_proposal (
  id             uuid PRIMARY KEY,
  client_id      uuid NOT NULL REFERENCES client (id),
  site_id        uuid,
  target_command text NOT NULL
                   CHECK (target_command IN ('cases.case.open', 'cases.caseComment.add', 'work.action.create')),
  input          jsonb NOT NULL,
  source_kind    text NOT NULL CHECK (source_kind IN ('mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file')),
  source_ref     text NOT NULL CHECK (length(source_ref) BETWEEN 1 AND 500),
  source_label   text CHECK (length(source_label) BETWEEN 1 AND 200),
  -- Idempotency: the source, the target and what it is about (set by the command).
  dedupe_key     text NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 700),
  agent          text NOT NULL CHECK (length(agent) BETWEEN 1 AND 100),
  proposed_by    uuid NOT NULL,
  proposed_at    timestamptz NOT NULL DEFAULT now(),
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'edited', 'rejected')),
  decided_by     uuid,
  decided_at     timestamptz,
  reject_reason  text CHECK (length(reject_reason) BETWEEN 1 AND 1000),
  -- The record an accepted (or edited) proposal became.
  result_id      uuid,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((status = 'open') = (decided_by IS NULL) AND (status = 'open') = (decided_at IS NULL)),
  CHECK (CASE WHEN status = 'rejected' THEN reject_reason IS NOT NULL ELSE reject_reason IS NULL END),
  CHECK (CASE WHEN status IN ('accepted', 'edited') THEN result_id IS NOT NULL ELSE result_id IS NULL END)
);
CREATE UNIQUE INDEX ai_proposal_dedupe ON ai_proposal (dedupe_key);
CREATE INDEX ai_proposal_open ON ai_proposal (client_id, site_id) WHERE status = 'open';

ALTER TABLE ai_proposal ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_proposal_internal ON ai_proposal FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- Insert and read; an update only records the decision. No DELETE: decided proposals stay as history.
GRANT SELECT, INSERT ON ai_proposal TO ocs_app;
GRANT UPDATE (status, decided_by, decided_at, reject_reason, result_id) ON ai_proposal TO ocs_app;
