-- 0039_add_form_answer_proposal — additive and reversible (ocs-db-migration); never edit once on main.
-- D-56 (2), Vlad 30 Nov (#249): an AI agent's answer on a store's form (D-37 channel 3) is a proposal, never a current
-- answer. A person accepts it (forms.answer.save in the same transaction: it becomes the current answer and links to
-- it) or rejects it with a reason. Decided proposals stay as history — rejected ones measure AI quality. Internal only.
CREATE TABLE form_answer_proposal (
  id              uuid PRIMARY KEY,
  client_id       uuid NOT NULL,
  request_id      uuid NOT NULL,
  field_id        uuid NOT NULL REFERENCES form_field (id),
  value           jsonb NOT NULL,
  -- The message the agent read it from (mail Message-ID, WhatsApp message id or a file reference).
  source_message  text NOT NULL CHECK (length(source_message) BETWEEN 1 AND 500),
  -- The agent's identity, as the actor's `via` (e.g. mcp:mail-agent), and the account it acted for.
  agent           text NOT NULL CHECK (length(agent) BETWEEN 1 AND 100),
  proposed_by     uuid NOT NULL,
  proposed_at     timestamptz NOT NULL DEFAULT now(),
  decision        text CHECK (decision IN ('accepted', 'rejected')),
  decided_by      uuid,
  decided_at      timestamptz,
  reject_reason   text CHECK (length(reject_reason) BETWEEN 1 AND 1000),
  -- The answer an accepted proposal became.
  answer_id       uuid REFERENCES form_answer (id),
  FOREIGN KEY (request_id, client_id) REFERENCES form_request (id, client_id),
  -- Undecided: no decider, no date. Decided: both.
  CHECK ((decision IS NULL) = (decided_by IS NULL) AND (decision IS NULL) = (decided_at IS NULL)),
  -- A reason exactly when rejected; an answer exactly when accepted (review of PR 257).
  CHECK (CASE WHEN decision = 'rejected' THEN reject_reason IS NOT NULL ELSE reject_reason IS NULL END),
  CHECK (CASE WHEN decision = 'accepted' THEN answer_id IS NOT NULL ELSE answer_id IS NULL END)
);
-- The open proposals of a form, for the PM's review list.
CREATE INDEX form_answer_proposal_open ON form_answer_proposal (request_id) WHERE decision IS NULL;

ALTER TABLE form_answer_proposal ENABLE ROW LEVEL SECURITY;
CREATE POLICY form_answer_proposal_internal ON form_answer_proposal FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- Insert and read; an update only records the decision. No DELETE: rejected proposals stay.
GRANT SELECT, INSERT ON form_answer_proposal TO ocs_app;
GRANT UPDATE (decision, decided_by, decided_at, reject_reason, answer_id) ON form_answer_proposal TO ocs_app;
