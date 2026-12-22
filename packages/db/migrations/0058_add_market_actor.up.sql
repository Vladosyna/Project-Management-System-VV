-- 0058_add_market_actor — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decision 1, 03-engineering-rules §7 "Scoped external token"): the market as its own actor kind. A person
-- who confirmed their e-mail acts through one link: one client, one country. The database works the scope out from the
-- link itself on every statement, so a revoked or expired link stops at once, whatever the code does.
ALTER TABLE audit_event DROP CONSTRAINT audit_event_actor_kind_check;
ALTER TABLE audit_event ADD CONSTRAINT audit_event_actor_kind_check
  CHECK (actor_kind IN ('staff', 'client', 'partner', 'system', 'market'));

-- A named contributor of a link (D-37): answers are recorded under them, never under the link.
CREATE TABLE market_contributor (
  id           uuid PRIMARY KEY,
  link_id      uuid NOT NULL REFERENCES market_link (id),
  name         text NOT NULL CHECK (btrim(name) <> ''),
  email        text NOT NULL CHECK (email = lower(email) AND email LIKE '%_@_%'),
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Set once the one-time code sent to the address (D-73) was entered.
  verified_at  timestamptz,
  UNIQUE (link_id, email)
);
ALTER TABLE market_contributor ENABLE ROW LEVEL SECURITY;
CREATE POLICY market_contributor_internal ON market_contributor FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT ON market_contributor TO ocs_app;
GRANT UPDATE (name, verified_at) ON market_contributor TO ocs_app;

-- The market's scope; empty for every other actor, before the e-mail is confirmed, and once the link is closed.
-- SECURITY DEFINER: the market reads neither the link nor the contributors.
CREATE FUNCTION app.market_scope() RETURNS TABLE (client_id uuid, country_code text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT l.client_id, l.country_code
    FROM market_contributor c JOIN market_link l ON l.id = c.link_id
    WHERE app.actor_kind() = 'market' AND c.id = app.actor_id() AND c.verified_at IS NOT NULL
      AND l.revoked_at IS NULL AND l.expires_at > now()
$$;
-- The stores of the scope: only what the market's page names them by. The site table itself stays closed.
CREATE FUNCTION app.market_sites() RETURNS TABLE (id uuid, project_id text, name text, city_name text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT s.id, s.project_id, s.name, s.city_name
    FROM site s JOIN app.market_scope() m ON m.client_id = s.client_id AND m.country_code = s.country_code
    WHERE s.archived_at IS NULL
$$;
REVOKE ALL ON FUNCTION app.market_scope(), app.market_sites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.market_scope(), app.market_sites() TO ocs_app;

CREATE POLICY form_request_market_read ON form_request FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND archived_at IS NULL AND site_id IN (SELECT id FROM app.market_sites()));
CREATE POLICY form_request_market_update ON form_request FOR UPDATE TO ocs_app
  USING (app.actor_kind() = 'market' AND archived_at IS NULL AND site_id IN (SELECT id FROM app.market_sites()))
  WITH CHECK (app.actor_kind() = 'market' AND archived_at IS NULL AND site_id IN (SELECT id FROM app.market_sites()));
-- The questions the market answers, of the templates its stores use; an added one only within its own scope.
CREATE POLICY form_field_market_read ON form_field FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND answered_by = 'market'
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.template_id = form_field.template_id)
         AND (form_field.client_id IS NULL
              OR EXISTS (SELECT 1 FROM app.market_scope() m WHERE m.client_id = form_field.client_id
                         AND (form_field.country_code IS NULL OR m.country_code = form_field.country_code))));
CREATE POLICY form_answer_market_read ON form_answer FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id)
         AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
CREATE POLICY form_answer_market_insert ON form_answer FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'market' AND answered_by = app.actor_id() AND answered_via = 'link'
              AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id)
              AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
-- An answer is only ever superseded.
CREATE POLICY form_answer_market_supersede ON form_answer FOR UPDATE TO ocs_app
  USING (app.actor_kind() = 'market' AND superseded_at IS NULL
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id)
         AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id))
  WITH CHECK (app.actor_kind() = 'market' AND superseded_at IS NOT NULL);
