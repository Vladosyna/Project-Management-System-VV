-- 0099_market_crew_fields — additive and reversible (ocs-db-migration); never edit once on main.
-- D-101: a crew member may now carry a passport number, for the letter to the store only. The market's page keeps what D-50
-- gives it: this function names the fields it hands out instead of passing the stored record on as it is.
CREATE OR REPLACE FUNCTION app.market_crews() RETURNS TABLE (site_id uuid, visit_on date, members jsonb)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT j.site_id, j.scheduled_on, (
      SELECT jsonb_agg(jsonb_build_object('firstName', m ->> 'firstName', 'lastName', m ->> 'lastName',
        'phone', m ->> 'phone', 'vehicle', m ->> 'vehicle') ORDER BY n)
      FROM jsonb_array_elements(c.members) WITH ORDINALITY AS e (m, n)
    )
    FROM app.market_sites() s
    JOIN installer_job j ON j.site_id = s.id AND j.archived_at IS NULL AND j.status IN ('approved', 'scheduled')
      AND j.scheduled_on >= current_date - 7
    JOIN LATERAL (
      SELECT n.members, n.outcome FROM installer_crew n WHERE n.job_id = j.id ORDER BY n.created_at DESC, n.id DESC LIMIT 1
    ) c ON c.outcome = 'confirmed'
    ORDER BY j.scheduled_on, j.site_id
$$;
