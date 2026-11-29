-- 0038_add_case_comment — additive and reversible (ocs-db-migration); never edit once on main.
-- D-53 (E6 AC3, AC8): the case thread. Staff, R&D (through delivery) and the client write in one thread. A comment is
-- `internal` or `client` (shown to the client). Staff comments are internal until a delivery person publishes them
-- (published_by / published_at); an R&D reply, also one synced from the platform ticket system (D-52 §5.6), arrives
-- internal. A client's own comment is always `client`. Clients get their first write right here: they may add a
-- comment, as themselves, only on their own client-visible cases that are not closed (RLS). Archive, never delete.
CREATE TABLE case_comment (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL,
  case_id       uuid NOT NULL,
  author_id     uuid NOT NULL,
  author_kind   text NOT NULL CHECK (author_kind IN ('staff', 'client', 'ticket_sync')),
  -- Shown to the client as this team, never a person's name (case-rules "Visibility"); NULL for client comments.
  team_label    text CHECK (team_label IN ('delivery', 'platform', 'algorithms', 'firmware', 'testing')),
  body          text NOT NULL CHECK (btrim(body) <> '' AND length(body) <= 10000),
  audience      text NOT NULL DEFAULT 'internal' CHECK (audience IN ('internal', 'client')),
  published_by  uuid,
  published_at  timestamptz,
  external_ref  text CHECK (btrim(external_ref) <> ''),
  created_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz,
  FOREIGN KEY (case_id, client_id) REFERENCES support_case (id, client_id),
  CHECK (author_kind <> 'client' OR (audience = 'client' AND team_label IS NULL)),
  CHECK (author_kind = 'client' OR team_label IS NOT NULL),
  -- A staff or synced comment reaches the client only when a person published it.
  CHECK (author_kind = 'client' OR (audience = 'client') = (published_at IS NOT NULL AND published_by IS NOT NULL))
);
CREATE INDEX case_comment_case ON case_comment (case_id, created_at);
CREATE UNIQUE INDEX case_comment_external ON case_comment (external_ref) WHERE external_ref IS NOT NULL;

ALTER TABLE case_comment ENABLE ROW LEVEL SECURITY;
CREATE POLICY case_comment_internal ON case_comment FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- The client reads the comments shown to it on its own client-visible cases.
CREATE POLICY case_comment_client_read ON case_comment FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'client' AND audience = 'client' AND archived_at IS NULL
         AND client_id = ANY (app.client_ids())
         AND EXISTS (SELECT 1 FROM support_case c WHERE c.id = case_id AND c.visibility = 'client'
                     AND c.archived_at IS NULL));
-- The client writes only as itself, only `client` comments, only on its own client-visible cases that are not closed.
CREATE POLICY case_comment_client_insert ON case_comment FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'client' AND author_kind = 'client' AND author_id = app.actor_id()
              AND audience = 'client' AND archived_at IS NULL AND client_id = ANY (app.client_ids())
              AND EXISTS (SELECT 1 FROM support_case c WHERE c.id = case_id AND c.client_id = case_comment.client_id
                          AND c.visibility = 'client' AND c.status <> 'closed' AND c.archived_at IS NULL));
-- No DELETE; clients cannot UPDATE (UPDATE goes through case_comment_internal, staff only).
GRANT SELECT, INSERT, UPDATE ON case_comment TO ocs_app;
