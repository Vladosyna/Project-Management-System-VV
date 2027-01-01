-- Reverts 0099_market_crew_fields: the function as 0098 made it.
CREATE OR REPLACE FUNCTION app.market_crews() RETURNS TABLE (site_id uuid, visit_on date, members jsonb)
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
