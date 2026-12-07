-- 0042_add_agent_token — additive and reversible (ocs-db-migration); never edit once on main.
-- D-61 (Vlad, 7 Dec): a personal token for an AI agent that cannot sign in with OAuth (tier C of "Connect an agent").
-- Staff only. The person creates it for themselves; it is shown once and only its SHA-256 hash is stored. It acts as
-- that person (same permissions, same RLS, proposals only, D-58), lives at most 90 days, and is revoked in one click.
-- Rows are never deleted: a revoked or expired token stays as history.
CREATE TABLE auth.agent_token (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES auth."user" (id),
  name         text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  token_hash   text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  -- The last characters of the token, so the person recognises it in the list.
  hint         text NOT NULL CHECK (length(hint) BETWEEN 4 AND 8),
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  last_used_at timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '90 days')
);
CREATE INDEX agent_token_user ON auth.agent_token (user_id);

ALTER TABLE auth.agent_token ENABLE ROW LEVEL SECURITY;
-- Business code: a staff member sees, creates and revokes only their own tokens.
CREATE POLICY agent_token_own ON auth.agent_token FOR ALL TO ocs_app
  USING (user_id = app.actor_id())
  WITH CHECK (user_id = app.actor_id() AND app.actor_kind() = 'staff');
GRANT SELECT (id, user_id, name, hint, created_at, expires_at, revoked_at, last_used_at), INSERT
  ON auth.agent_token TO ocs_app;
GRANT UPDATE (revoked_at) ON auth.agent_token TO ocs_app;
-- The token check, before there is an actor: finds a token by its hash and records its use. No insert, no delete.
CREATE POLICY agent_token_check ON auth.agent_token FOR ALL TO ocs_auth USING (true) WITH CHECK (true);
GRANT SELECT, UPDATE (last_used_at) ON auth.agent_token TO ocs_auth;
