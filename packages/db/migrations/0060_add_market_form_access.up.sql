-- 0060_add_market_form_access — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5 (D-37 decisions 1 and 4, D-72): what the market's page needs to show the right questions: the name of the forms
-- its stores use, and which questions are switched off or optional for it. The settings themselves stay closed: they
-- hold the staff's reasons and names, so a function returns only what decides the question.
CREATE POLICY form_template_market_read ON form_template FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market'
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.template_id = form_template.id));

CREATE FUNCTION app.market_settings()
  RETURNS TABLE (field_id uuid, site_id uuid, country_code text, action text, requirement text, created_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    SELECT o.field_id, o.site_id, o.country_code, o.action, o.requirement, o.created_at
    FROM form_field_override o JOIN app.market_scope() m ON m.client_id = o.client_id
    WHERE o.archived_at IS NULL AND (o.country_code IS NULL OR o.country_code = m.country_code)
$$;
REVOKE ALL ON FUNCTION app.market_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.market_settings() TO ocs_app;
