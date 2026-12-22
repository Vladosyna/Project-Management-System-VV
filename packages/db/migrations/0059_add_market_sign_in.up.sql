-- 0059_add_market_sign_in — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decision 1, D-73): a person of the market signs in with the link and a one-time code sent to their e-mail.
-- Only hashes are stored. Internal: the market never reads these tables, the system handles them.
CREATE TABLE market_code (
  id              uuid PRIMARY KEY,
  contributor_id  uuid NOT NULL REFERENCES market_contributor (id),
  code_hash       text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  attempts        integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  used_at         timestamptz
);
CREATE INDEX market_code_recent ON market_code (contributor_id, created_at);

CREATE TABLE market_session (
  id              uuid PRIMARY KEY,
  contributor_id  uuid NOT NULL REFERENCES market_contributor (id),
  token_hash      text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL
);

ALTER TABLE market_code ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_session ENABLE ROW LEVEL SECURITY;
-- Not even staff: only the system signs people in.
CREATE POLICY market_code_system ON market_code FOR ALL TO ocs_app
  USING (app.actor_kind() = 'system') WITH CHECK (app.actor_kind() = 'system');
CREATE POLICY market_session_system ON market_session FOR ALL TO ocs_app
  USING (app.actor_kind() = 'system') WITH CHECK (app.actor_kind() = 'system');
GRANT SELECT, INSERT ON market_code, market_session TO ocs_app;
GRANT UPDATE (attempts, used_at) ON market_code TO ocs_app;
