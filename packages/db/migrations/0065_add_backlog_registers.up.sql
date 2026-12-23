-- 0065_add_backlog_registers — additive and reversible (ocs-db-migration); never edit once on main.
-- D-58 backlog (order accepted by Vlad): I6 access register, I12 decision requests, I1 supplier terms, I3 PO-gate
-- exception, I8 accuracy tests. All internal: no client, partner or market reads or writes any of them.

-- I6: who holds which role in a client's system, since when, until when. Never a password or a key (rule 6).
CREATE TABLE system_access (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL REFERENCES client (id),
  system      text NOT NULL CHECK (btrim(system) <> ''),
  role        text NOT NULL CHECK (btrim(role) <> ''),
  holder_id   uuid NOT NULL,
  granted_on  date NOT NULL,
  expires_on  date CHECK (expires_on >= granted_on),
  note        text,
  revoked_on  date CHECK (revoked_on >= granted_on),
  recorded_by uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE UNIQUE INDEX system_access_held ON system_access (client_id, lower(system), lower(role), holder_id)
  WHERE revoked_on IS NULL AND archived_at IS NULL;

-- I12: a question somebody has to decide, with its options and the answer. Decided once; a new question is a new row.
CREATE TABLE decision_request (
  id          uuid PRIMARY KEY,
  client_id   uuid REFERENCES client (id),
  site_id     uuid REFERENCES site (id),
  question    text NOT NULL CHECK (btrim(question) <> ''),
  context     text,
  options     jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array'),
  decider_id  uuid NOT NULL,
  due         date NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'decided', 'withdrawn')),
  answer      text,
  reason      text,
  closed_by   uuid,
  closed_at   timestamptz,
  asked_by    uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (site_id IS NULL OR client_id IS NOT NULL),
  CHECK ((status = 'open') = (closed_by IS NULL) AND (status = 'open') = (closed_at IS NULL)),
  CHECK ((status = 'decided') = (answer IS NOT NULL AND btrim(answer) <> ''))
);
CREATE INDEX decision_request_open ON decision_request (decider_id, due) WHERE status = 'open';

-- I1: the terms agreed with a supplier. A change archives the row and adds the new version.
CREATE TABLE supplier_terms (
  id                uuid PRIMARY KEY,
  partner_id        uuid NOT NULL REFERENCES partner (id),
  currency          text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  credit_limit      numeric(14, 2) CHECK (credit_limit >= 0),
  payment_days      integer CHECK (payment_days BETWEEN 0 AND 365),
  advance_percent   numeric(5, 2) CHECK (advance_percent BETWEEN 0 AND 100),
  cancellation_rule text,
  standby_rule      text,
  valid_from        date NOT NULL,
  source_ref        text,
  recorded_by       uuid NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  archived_at       timestamptz
);
CREATE UNIQUE INDEX supplier_terms_active ON supplier_terms (partner_id) WHERE archived_at IS NULL;

-- I3: a letter of commitment instead of the client PO (SOP-DEL-01 §8 C2) until a due date, approved by the sponsor.
CREATE TABLE po_exception (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  site_id      uuid NOT NULL,
  letter_ref   text NOT NULL CHECK (btrim(letter_ref) <> ''),
  po_due       date NOT NULL,
  requested_by uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  approved_by  uuid,
  approved_at  timestamptz,
  archived_at  timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((approved_by IS NULL) = (approved_at IS NULL))
);
CREATE UNIQUE INDEX po_exception_active ON po_exception (site_id) WHERE archived_at IS NULL;

-- I8: one accuracy test of a counting point: what the system counted against what a person counted.
CREATE TABLE accuracy_test (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  site_id      uuid NOT NULL,
  sn           text NOT NULL CHECK (btrim(sn) <> ''),
  metric       text NOT NULL CHECK (metric IN ('people_in', 'people_out', 'gender', 'age', 'queue', 'engagement')),
  window_from  timestamptz NOT NULL,
  window_to    timestamptz NOT NULL,
  system_count integer NOT NULL CHECK (system_count >= 0),
  manual_count integer NOT NULL CHECK (manual_count > 0),
  note         text,
  case_id      uuid REFERENCES support_case (id),
  tested_by    uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK (window_to > window_from)
);
CREATE INDEX accuracy_test_site ON accuracy_test (site_id, sn) WHERE archived_at IS NULL;
-- I8: the accuracy a client accepts per metric. A change archives the row and adds the new one.
CREATE TABLE accuracy_threshold (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL REFERENCES client (id),
  metric      text NOT NULL CHECK (metric IN ('people_in', 'people_out', 'gender', 'age', 'queue', 'engagement')),
  min_percent numeric(5, 2) NOT NULL CHECK (min_percent > 0 AND min_percent <= 100),
  source_ref  text,
  set_by      uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE UNIQUE INDEX accuracy_threshold_active ON accuracy_threshold (client_id, metric) WHERE archived_at IS NULL;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['system_access', 'decision_request', 'supplier_terms', 'po_exception', 'accuracy_test',
                           'accuracy_threshold'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO ocs_app USING (app.is_internal()) WITH CHECK (app.is_internal())',
                   t || '_internal', t);
    -- No DELETE (SOP-DEL-02 "never delete").
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO ocs_app', t);
  END LOOP;
END $$;
