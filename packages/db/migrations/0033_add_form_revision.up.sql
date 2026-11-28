-- 0033_add_form_revision — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-2 (D-37, market-input-in-ocs.md §1): every submission of a store's form, and every later change, is frozen as a
-- revision — the answer set at that moment, who submitted it, when, and the changed fields with the reason. Never
-- overwritten. The exported PDF/XLSX of a revision is a stored_file (owner form_request, D-46). Internal only.
CREATE TABLE form_revision (
  id              uuid PRIMARY KEY,
  client_id       uuid NOT NULL,
  request_id      uuid NOT NULL,
  revision        integer NOT NULL CHECK (revision > 0),
  -- [{fieldId, key, value}] at submission.
  answers         jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'array'),
  -- [{fieldId, key, reason}] changed since the previous revision; empty for the first.
  changed_fields  jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(changed_fields) = 'array'),
  submitted_by    uuid NOT NULL,
  submitted_via   text NOT NULL CHECK (submitted_via IN ('link', 'excel', 'agent', 'staff')),
  submitted_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, revision),
  FOREIGN KEY (request_id, client_id) REFERENCES form_request (id, client_id)
);

ALTER TABLE form_revision ENABLE ROW LEVEL SECURITY;
CREATE POLICY form_revision_internal ON form_revision FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- Frozen: insert and read only; no UPDATE, no DELETE.
GRANT SELECT, INSERT ON form_revision TO ocs_app;
