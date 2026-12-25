-- 0094_add_market_firewall — additive and reversible (ocs-db-migration); never edit once on main.
-- I10, D-87 (2): the market's IT sees what its stores' firewall must open, and only those lines. The lists themselves stay
-- closed to it: a function returns the addresses and ports of the link's own client and country, without the platform, the
-- region, the note or who entered them. Nothing for anybody but a market actor with a link in force (app.market_scope).
CREATE FUNCTION app.market_firewall() RETURNS TABLE (purpose text, hosts text[], ip text, ports integer[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT e.purpose, e.hosts, host(e.ip), e.ports
    FROM app.market_scope() m
    JOIN client_network n ON n.client_id = m.client_id AND n.country_code = m.country_code AND n.archived_at IS NULL
    JOIN network_endpoint e ON e.platform = n.platform AND lower(e.region) = lower(n.region) AND e.archived_at IS NULL
    ORDER BY e.purpose DESC, e.ip
$$;
REVOKE ALL ON FUNCTION app.market_firewall() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.market_firewall() TO ocs_app;
