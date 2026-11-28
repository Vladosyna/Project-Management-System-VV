-- 0035_add_staff_dingtalk — additive and reversible (ocs-db-migration); never edit once on main.
-- E9 AC1: a staff member's DingTalk identity, so work notices reach the right person (userId for asyncsend_v2) and
-- DingTalk actions map back to an OCS user (unionId). Staff only — clients and partners are never linked (CLAUDE.md
-- rule 4); the command checks the kind. Kept apart from auth."user" (better-auth owns that table). Internal only.
CREATE TABLE staff_dingtalk (
  user_id          uuid PRIMARY KEY REFERENCES auth."user" (id),
  dingtalk_user_id text NOT NULL CHECK (dingtalk_user_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  union_id         text CHECK (union_id IS NULL OR btrim(union_id) <> ''),
  linked_by        uuid NOT NULL,
  linked_at        timestamptz NOT NULL DEFAULT now(),
  -- A wrong link is ended, never deleted; a new link replaces it (UPDATE of the row).
  unlinked_at      timestamptz
);
-- One live link per DingTalk account.
CREATE UNIQUE INDEX staff_dingtalk_user_live ON staff_dingtalk (dingtalk_user_id) WHERE unlinked_at IS NULL;
CREATE UNIQUE INDEX staff_dingtalk_union_live ON staff_dingtalk (union_id) WHERE unlinked_at IS NULL AND union_id IS NOT NULL;

ALTER TABLE staff_dingtalk ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_dingtalk_internal ON staff_dingtalk FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT, UPDATE ON staff_dingtalk TO ocs_app;
