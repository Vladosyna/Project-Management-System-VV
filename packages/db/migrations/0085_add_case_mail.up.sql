-- 0085_add_case_mail — additive and reversible (ocs-db-migration); never edit once on main.
-- E7 (D-08): one e-mail of the case mailbox, kept once by its Message-ID. It waits in the inbox until it belongs to a
-- case: by its tag [CS-nnnn] or a known thread by itself, otherwise a person decides. Internal only: names, addresses and
-- text of clients and partners are in it. What was written is never changed and never deleted.
CREATE TABLE case_mail (
  id              uuid PRIMARY KEY,
  message_id      text NOT NULL UNIQUE CHECK (length(message_id) BETWEEN 3 AND 998),
  -- The Message-ID of the first message of the conversation: how a thread is known (D-08).
  thread_id       text NOT NULL CHECK (length(thread_id) BETWEEN 3 AND 998),
  -- in: somebody wrote to us; out: a copy of what a colleague sent (R30 counts from the last one in).
  direction       text NOT NULL CHECK (direction IN ('in', 'out')),
  from_address    text NOT NULL CHECK (length(from_address) BETWEEN 3 AND 320),
  from_name       text CHECK (length(from_name) <= 200),
  subject         text NOT NULL CHECK (length(subject) <= 998),
  body            text NOT NULL CHECK (length(body) <= 100000),
  attachment_names text[] NOT NULL DEFAULT '{}',
  sent_at         timestamptz NOT NULL,
  received_at     timestamptz NOT NULL DEFAULT now(),
  state           text NOT NULL DEFAULT 'inbox' CHECK (state IN ('inbox', 'linked', 'dismissed')),
  client_id       uuid,
  case_id         uuid,
  -- Null while linked by itself (tag or thread); otherwise the person who decided.
  decided_by      uuid,
  decided_at      timestamptz,
  dismiss_reason  text CHECK (length(btrim(dismiss_reason)) BETWEEN 1 AND 500),
  FOREIGN KEY (case_id, client_id) REFERENCES support_case (id, client_id),
  CHECK ((state = 'linked') = (case_id IS NOT NULL)),
  CHECK ((case_id IS NULL) = (client_id IS NULL)),
  CHECK ((state = 'inbox') = (decided_at IS NULL)),
  CHECK ((state = 'dismissed') = (dismiss_reason IS NOT NULL)),
  CHECK (state <> 'dismissed' OR decided_by IS NOT NULL)
);
CREATE INDEX case_mail_thread ON case_mail (thread_id);
CREATE INDEX case_mail_case ON case_mail (case_id, sent_at);
CREATE INDEX case_mail_inbox ON case_mail (received_at) WHERE state = 'inbox';

ALTER TABLE case_mail ENABLE ROW LEVEL SECURITY;
CREATE POLICY case_mail_internal ON case_mail FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- An update only decides where the message belongs.
GRANT SELECT, INSERT ON case_mail TO ocs_app;
GRANT UPDATE (state, client_id, case_id, decided_by, decided_at, dismiss_reason) ON case_mail TO ocs_app;
