-- 0089_add_site_extra_pms — additive and reversible (ocs-db-migration); never edit once on main.
-- D-89 (Vlad, 24 Dec): a store has one main PM and may have more PMs beside. They see it as their own, get the same
-- reminders and read its restricted notes. Who added whom and when is in the audit log.
ALTER TABLE site
  ADD COLUMN extra_pm_ids uuid[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(extra_pm_ids) <= 10 AND array_position(extra_pm_ids, NULL) IS NULL),
  ADD CONSTRAINT site_extra_pm_not_main CHECK (pm_id IS NULL OR NOT pm_id = ANY (extra_pm_ids));

-- D-28 readers, now with the PMs beside the main one.
CREATE OR REPLACE FUNCTION app.may_read_restricted(project uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT app.actor_kind() = 'staff' AND (
      app.actor_roles() && ARRAY['director', 'sponsor']
      OR EXISTS (SELECT 1 FROM site s
                 WHERE s.id = project
                   AND (app.actor_id() IN (s.sales_owner_id, s.pm_id) OR app.actor_id() = ANY (s.extra_pm_ids))))
  $$;
