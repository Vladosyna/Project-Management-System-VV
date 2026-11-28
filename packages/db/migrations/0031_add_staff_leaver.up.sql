-- 0031_add_staff_leaver — additive and reversible (ocs-db-migration); never edit once on main.
-- D-34 C8, E13 AC3, R26/R33: a staff member flagged as leaving, with the person who takes over. The owner-transfer
-- command moves every open item, site, case and thread to the successor with a handover note (one audit event);
-- R33 flags anything still owned by a leaver. Kept apart from auth."user" (better-auth owns that table). Internal only.
CREATE TABLE staff_leaver (
  user_id       uuid PRIMARY KEY REFERENCES auth."user" (id),
  left_on       date NOT NULL,
  successor_id  uuid REFERENCES auth."user" (id) CHECK (successor_id IS DISTINCT FROM user_id),
  handover_note text CHECK (btrim(handover_note) <> ''),
  flagged_by    uuid NOT NULL,
  flagged_at    timestamptz NOT NULL DEFAULT now(),
  -- A flag set by mistake is withdrawn, never deleted.
  withdrawn_at  timestamptz
);

ALTER TABLE staff_leaver ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_leaver_internal ON staff_leaver FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT, UPDATE ON staff_leaver TO ocs_app;
