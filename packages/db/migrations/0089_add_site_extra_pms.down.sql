-- Reverts 0089_add_site_extra_pms. The readers of restricted notes are again those of 0010.
CREATE OR REPLACE FUNCTION app.may_read_restricted(project uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT app.actor_kind() = 'staff' AND (
      app.actor_roles() && ARRAY['director', 'sponsor']
      OR EXISTS (SELECT 1 FROM site s
                 WHERE s.id = project AND app.actor_id() IN (s.sales_owner_id, s.pm_id)))
  $$;
ALTER TABLE site DROP CONSTRAINT site_extra_pm_not_main, DROP COLUMN extra_pm_ids;
