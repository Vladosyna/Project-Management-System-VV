-- 0062_add_market_submission — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-5, MI-6 (D-37 decision 5): the market submits its store's form; the submission and every later change are frozen as
-- a revision. It writes revisions but never reads them: a revision written by staff holds internal answers. Comments
-- are the two columns of the market's file, market and Vionvision; the market reads those under its own questions.
CREATE POLICY form_revision_market_insert ON form_revision FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'market' AND submitted_by = app.actor_id() AND submitted_via = 'link'
              AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id));

CREATE POLICY form_comment_market_read ON form_comment FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'market' AND archived_at IS NULL
         AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id)
         AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
CREATE POLICY form_comment_market_insert ON form_comment FOR INSERT TO ocs_app
  WITH CHECK (app.actor_kind() = 'market' AND side = 'market' AND author_id = app.actor_id() AND archived_at IS NULL
              AND EXISTS (SELECT 1 FROM form_request r WHERE r.id = request_id)
              AND EXISTS (SELECT 1 FROM form_field f WHERE f.id = field_id));
