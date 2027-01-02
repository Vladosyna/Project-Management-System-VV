-- 0100_erase_crew_passports — additive and reversible (ocs-db-migration); never edit once on main.
-- D-101: a passport number is kept only until the visit is over. It is taken out of every list of a job whose visit (else the
-- store's planned installation, else the day of the list) lies before the given day; the people stay. ocs_app still cannot
-- change a list: this function removes that one field and does nothing else. Gone for good: the down path restores no number.
CREATE FUNCTION app.erase_crew_passports(before date) RETURNS integer
  LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    WITH erased AS (
      UPDATE installer_crew c
      SET members = (SELECT jsonb_agg(m - 'passport' ORDER BY n)
                     FROM jsonb_array_elements(c.members) WITH ORDINALITY AS e (m, n))
      FROM installer_job j JOIN site s ON s.id = j.site_id
      WHERE app.is_internal() AND j.id = c.job_id
        AND greatest(coalesce(j.scheduled_on, s.planned_installation_date), c.created_at::date) < before
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(c.members) m WHERE m ->> 'passport' IS NOT NULL)
      RETURNING 1
    )
    SELECT count(*)::integer FROM erased
$$;
REVOKE ALL ON FUNCTION app.erase_crew_passports(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.erase_crew_passports(date) TO ocs_app;
