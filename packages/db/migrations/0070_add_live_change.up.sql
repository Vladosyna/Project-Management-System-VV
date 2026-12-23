-- 0070_add_live_change — additive and reversible (ocs-db-migration); never edit once on main.
-- R22 (domain/rules.md), Change-management SOP (company 07) Part 1: a change to devices live at a store. Before: tested and
-- signed off, a way back, the client told; then made; then its success shown. One row per store; stores changed together
-- share group_id. Not "done" without the client's notice: the table refuses it too. Internal only.
CREATE TABLE live_change (
  id             uuid PRIMARY KEY,
  group_id       uuid NOT NULL,
  client_id      uuid NOT NULL,
  site_id        uuid NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('firmware', 'configuration', 'remote_command', 'physical')),
  description    text NOT NULL CHECK (btrim(description) <> ''),
  planned_on     date NOT NULL,
  owner_id       uuid NOT NULL,
  sign_off_ref   text NOT NULL CHECK (btrim(sign_off_ref) <> ''),
  rollback_plan  text NOT NULL CHECK (btrim(rollback_plan) <> ''),
  created_by     uuid NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  -- The client was told, approved it, or its contract leaves it to Vionvision; with where that is written.
  notice_kind    text CHECK (notice_kind IN ('notice', 'approval', 'contract')),
  notice_on      date,
  notice_ref     text,
  executed_on    date,
  outcome        text CHECK (outcome IN ('succeeded', 'failed', 'rolled_back')),
  -- The on-site check or platform log that shows it.
  outcome_ref    text,
  archived_at    timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK (num_nonnulls(notice_kind, notice_on, notice_ref) IN (0, 3)),
  CHECK (executed_on IS NULL OR (notice_kind IS NOT NULL AND executed_on >= notice_on)),
  CHECK (outcome IS NULL OR (executed_on IS NOT NULL AND btrim(outcome_ref) <> ''))
);
CREATE INDEX live_change_planned ON live_change (planned_on) WHERE archived_at IS NULL;
ALTER TABLE live_change ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_change_internal ON live_change FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON live_change TO ocs_app;
