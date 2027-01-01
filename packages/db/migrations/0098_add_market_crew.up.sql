-- 0098_add_market_crew — additive and reversible (ocs-db-migration); never edit once on main.
-- PC AC2, D-50: the client's market sees the people who come to its store, for the visit it has to let in: names, mobile
-- phone, vehicle. Only the newest list and only once a person confirmed it; only for a visit with a date that is still to
-- close, and never longer than a week after that date, so a job nobody closed does not keep the data open. Never the
-- installer company, the job or who confirmed. Nothing for anybody but a market actor with a link in force.
CREATE FUNCTION app.market_crews() RETURNS TABLE (site_id uuid, visit_on date, members jsonb)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.site_id, j.scheduled_on, c.members
    FROM app.market_sites() s
    JOIN installer_job j ON j.site_id = s.id AND j.archived_at IS NULL AND j.status IN ('approved', 'scheduled')
      AND j.scheduled_on >= current_date - 7
    JOIN LATERAL (
      SELECT n.members, n.outcome FROM installer_crew n WHERE n.job_id = j.id ORDER BY n.created_at DESC, n.id DESC LIMIT 1
    ) c ON c.outcome = 'confirmed'
    ORDER BY j.scheduled_on, j.site_id
$$;
REVOKE ALL ON FUNCTION app.market_crews() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.market_crews() TO ocs_app;
