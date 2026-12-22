-- 0057_add_market_link — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decision 1, 03-engineering-rules §7): one link per client and country, through which the market fills its
-- forms. Only the hash of its token is stored. Internal: staff issue and revoke it; the link's own access comes later.
CREATE TABLE market_link (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL REFERENCES client (id),
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  token_hash   text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at   timestamptz NOT NULL,
  created_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_by   uuid,
  revoked_at   timestamptz,
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);
-- One link per market until it is revoked; a new one needs the old one revoked first.
CREATE UNIQUE INDEX market_link_active ON market_link (client_id, country_code) WHERE revoked_at IS NULL;
ALTER TABLE market_link ENABLE ROW LEVEL SECURITY;
CREATE POLICY market_link_internal ON market_link FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE, and an update only revokes: scope, token and expiry never change.
GRANT SELECT, INSERT ON market_link TO ocs_app;
GRANT UPDATE (revoked_by, revoked_at) ON market_link TO ocs_app;
