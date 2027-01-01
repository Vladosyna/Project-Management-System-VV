-- 0097_add_installer_page — additive and reversible (ocs-db-migration); never edit once on main.
-- PC AC1, E12 AC2 (Vlad, 1 Jan 2027): the site page of a store, shown to the installer in its cabinet instead of a PDF. The
-- answers of a market are free text, so a director or PM looks at the page and shows it, as they did with the PDF; the
-- installer sees that copy, never the forms. Showing it again replaces the copy, taking it back ends it.
CREATE TABLE installer_page (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  site_id     uuid NOT NULL,
  -- {devices, facts, readiness} as the page had them; written by the command only. No price, name or contact.
  content     jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  created_by  uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);
CREATE UNIQUE INDEX installer_page_one ON installer_page (site_id) WHERE archived_at IS NULL;
CREATE INDEX installer_page_client ON installer_page (client_id);

ALTER TABLE installer_page ENABLE ROW LEVEL SECURITY;
CREATE POLICY installer_page_internal ON installer_page FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- A copy is replaced, never changed or deleted: only its end is written.
GRANT SELECT, INSERT, UPDATE (archived_at) ON installer_page TO ocs_app;

-- The page of the store of an own job, until the work is done or cancelled. The table itself stays closed to an installer.
CREATE FUNCTION app.partner_store_page(job uuid) RETURNS TABLE (content jsonb, shown_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT p.content, p.created_at
    FROM app.partner_jobs() j JOIN installer_page p ON p.site_id = j.site_id AND p.archived_at IS NULL
    WHERE j.id = job AND j.status NOT IN ('done', 'cancelled')
$$;
-- What the store's firewall must open, as it is now: the same lines its market sees (app.market_firewall, 0094), and only
-- with a page shown. Without the platform, the region, the note or who entered them (D-87).
CREATE FUNCTION app.partner_firewall(job uuid) RETURNS TABLE (purpose text, hosts text[], ip text, ports integer[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT e.purpose, e.hosts, host(e.ip), e.ports
    FROM app.partner_jobs() j
    JOIN site s ON s.id = j.site_id
    JOIN client_network n ON n.client_id = s.client_id AND n.country_code = s.country_code AND n.archived_at IS NULL
    JOIN network_endpoint e ON e.platform = n.platform AND lower(e.region) = lower(n.region) AND e.archived_at IS NULL
    WHERE j.id = job AND EXISTS (SELECT 1 FROM app.partner_store_page(job))
    ORDER BY e.purpose DESC, e.ip
$$;
REVOKE ALL ON FUNCTION app.partner_store_page(uuid), app.partner_firewall(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.partner_store_page(uuid), app.partner_firewall(uuid) TO ocs_app;
