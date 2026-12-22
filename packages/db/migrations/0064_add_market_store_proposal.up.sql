-- 0064_add_market_store_proposal — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decision 1): the market proposes a store that is missing from its list. It adds and reads proposals of its
-- own client and country only and never changes one; a person at Vionvision creates the store or refuses with a reason.
CREATE TABLE market_store_proposal (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL REFERENCES client (id),
  country_code  text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  name          text NOT NULL CHECK (btrim(name) <> ''),
  city_name     text NOT NULL CHECK (btrim(city_name) <> ''),
  address       text,
  opening_on    date,
  note          text,
  proposed_by   uuid NOT NULL REFERENCES market_contributor (id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected')),
  decided_by    uuid,
  decided_at    timestamptz,
  -- The market reads it.
  reject_reason text,
  site_id       uuid REFERENCES site (id),
  CHECK ((status = 'open') = (decided_by IS NULL) AND (status = 'open') = (decided_at IS NULL)),
  CHECK ((status = 'accepted') = (site_id IS NOT NULL)),
  CHECK ((status = 'rejected') = (reject_reason IS NOT NULL AND btrim(reject_reason) <> ''))
);
CREATE INDEX market_store_proposal_scope ON market_store_proposal (client_id, country_code);
ALTER TABLE market_store_proposal ENABLE ROW LEVEL SECURITY;
CREATE POLICY market_store_proposal_internal ON market_store_proposal FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY market_store_proposal_market_read ON market_store_proposal FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND (client_id, country_code) IN (SELECT m.client_id, m.country_code FROM app.market_scope() m));
CREATE POLICY market_store_proposal_market_insert ON market_store_proposal FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'market' AND proposed_by = app.actor_id() AND status = 'open'
              AND (client_id, country_code) IN (SELECT m.client_id, m.country_code FROM app.market_scope() m));
-- No DELETE (SOP-DEL-02 "never delete"): a decided proposal stays, and what the market wrote is never changed.
GRANT SELECT, INSERT ON market_store_proposal TO ocs_app;
GRANT UPDATE (status, decided_by, decided_at, reject_reason, site_id) ON market_store_proposal TO ocs_app;
