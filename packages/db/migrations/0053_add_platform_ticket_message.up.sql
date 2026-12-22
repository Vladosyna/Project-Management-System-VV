-- 0053_add_platform_ticket_message — additive and reversible (ocs-db-migration); never edit once on main.
-- D-65 (3): a comment a person writes on a platform ticket; the client reads it there. The row is written before the
-- call to the ticket centre, so an unclear answer is never sent twice. Internal only: clients read it on their side.
CREATE TABLE platform_ticket_message (
  id           uuid PRIMARY KEY,
  ticket_id    uuid NOT NULL REFERENCES platform_ticket (id),
  -- The ticket's client when the comment was written: a ticket without a client takes no comment.
  client_id    uuid NOT NULL REFERENCES client (id),
  body         text NOT NULL CHECK (btrim(body) <> '' AND length(body) <= 2000),
  status       text NOT NULL CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'unclear')),
  error        text,
  -- Who really wrote it: on the platform it appears under the account OCS uses (D-65 (5)).
  written_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  attempted_at timestamptz,
  finished_at  timestamptz,
  archived_at  timestamptz
);
CREATE INDEX platform_ticket_message_ticket ON platform_ticket_message (ticket_id, created_at);
-- The same words wait or stand on a ticket once: a double click never reaches the client twice.
CREATE UNIQUE INDEX platform_ticket_message_once ON platform_ticket_message (ticket_id, md5(body))
  WHERE status <> 'failed' AND archived_at IS NULL;
ALTER TABLE platform_ticket_message ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_ticket_message_internal ON platform_ticket_message FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive with archived_at (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON platform_ticket_message TO ocs_app;
