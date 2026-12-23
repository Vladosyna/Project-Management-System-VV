-- 0071_add_capability — additive and reversible (ocs-db-migration); never edit once on main.
-- Capability matrix (D-34 C9; PRD v0.3 "Capability"): one answer to "can we?" for a feature on a device model, narrowed to
-- a firmware, an algorithm version or a country (market law) where the answer depends on it. One answer in force per
-- question: another answer replaces it and says why (R21). No client data. Internal only.
CREATE TABLE capability (
  id                 uuid PRIMARY KEY,
  feature            text NOT NULL CHECK (btrim(feature) <> ''),
  model              text NOT NULL CHECK (btrim(model) <> ''),
  firmware           text,
  algorithm_version  text,
  country_code       text CHECK (country_code ~ '^[A-Z]{2}$'),
  status             text NOT NULL CHECK (status IN ('available', 'beta', 'roadmap', 'not_possible')),
  -- Conditions and limits, in words a PM can pass on.
  note               text,
  evidence           text NOT NULL CHECK (btrim(evidence) <> ''),
  owner_id           uuid NOT NULL,
  answered_on        date NOT NULL,
  -- Why it replaces an earlier answer with another status.
  change_reason      text,
  recorded_by        uuid NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  archived_at        timestamptz
);
CREATE UNIQUE INDEX capability_question ON capability
  (lower(feature), lower(model), lower(coalesce(firmware, '')), lower(coalesce(algorithm_version, '')), coalesce(country_code, ''))
  WHERE archived_at IS NULL;
ALTER TABLE capability ENABLE ROW LEVEL SECURITY;
CREATE POLICY capability_internal ON capability FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON capability TO ocs_app;
