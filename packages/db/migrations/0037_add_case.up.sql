-- 0037_add_case (cases, case devices, work items, work-item ETA history) — additive and reversible (ocs-db-migration);
-- never edit once on main.
-- E6 (domain/case-rules.md, D-03, D-52): a case CS-nnnn is the client's problem, one thread from first message to fix;
-- work items (ALG-, PLT-, FW-, DEL-, TST-) are the teams' tasks under it. The case ETA is the latest ETA of its open
-- blocking work items (derived in code, not stored). Staff see everything. A client reads only its own cases marked
-- client-visible, and only through the client projection (no internal ETA, no R&D names): work items and ETA history
-- are internal only. `external_ref` is the platform ticket id of the two-way sync (D-52). Never deleted: archive.
CREATE SEQUENCE support_case_no;
CREATE TABLE support_case (
  id                    uuid PRIMARY KEY,
  client_id             uuid NOT NULL REFERENCES client (id),
  number                integer NOT NULL UNIQUE DEFAULT nextval('support_case_no'),
  site_id               uuid,
  type                  text NOT NULL CHECK (type IN ('bug', 'data', 'feature', 'configuration', 'hardware', 'network',
                          'infrastructure', 'question', 'security')),
  priority              text NOT NULL CHECK (priority IN ('P0', 'P1', 'P2')),
  owner_id              uuid NOT NULL,
  status                text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triaged', 'in_progress', 'waiting',
                          'fix_ready', 'verifying', 'resolved', 'closed')),
  waiting_on            text CHECK (waiting_on IN ('client', 'partner', 'other_team')),
  title                 text NOT NULL CHECK (btrim(title) <> ''),
  client_title          text CHECK (btrim(client_title) <> ''),
  description           text,
  -- Triage facts (case-rules "Triage"); required before a work item goes to R&D (checked by the command).
  firmware_version      text,
  algorithm_version     text,
  window_from           timestamptz,
  window_to             timestamptz,
  evidence              text,
  committed_client_date date,
  visibility            text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal', 'client')),
  root_cause            text CHECK (btrim(root_cause) <> ''),
  category              text CHECK (btrim(category) <> ''),
  fix_type              text CHECK (fix_type IN ('release', 'configuration', 'on_site', 'client_side', 'no_change')),
  linked_change         text,
  closed_at             timestamptz,
  external_ref          text CHECK (btrim(external_ref) <> ''),
  source_kind           text NOT NULL CHECK (source_kind IN ('manual', 'mail', 'dingtalk', 'portal', 'ticket_sync')),
  source_ref            text,
  created_by            uuid NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  archived_at           timestamptz,
  UNIQUE (id, client_id),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((status = 'waiting') = (waiting_on IS NOT NULL)),
  CHECK (window_from IS NULL OR window_to IS NULL OR window_from <= window_to),
  -- Closing needs root cause, category and fix type (E6 AC5).
  CHECK (status <> 'closed' OR (root_cause IS NOT NULL AND category IS NOT NULL AND fix_type IS NOT NULL
         AND closed_at IS NOT NULL)),
  -- A client-visible case needs a client-facing title (case-rules "Visibility").
  CHECK (visibility = 'internal' OR client_title IS NOT NULL)
);
CREATE UNIQUE INDEX support_case_external ON support_case (external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX support_case_client ON support_case (client_id, status);
CREATE INDEX support_case_site ON support_case (site_id);
CREATE INDEX support_case_owner ON support_case (owner_id) WHERE status <> 'closed' AND archived_at IS NULL;

-- The devices a case is about, by SN (a device record may not exist yet).
CREATE TABLE case_device (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  case_id     uuid NOT NULL,
  sn          text NOT NULL CHECK (btrim(sn) <> ''),
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  FOREIGN KEY (case_id, client_id) REFERENCES support_case (id, client_id)
);
CREATE UNIQUE INDEX case_device_sn ON case_device (case_id, upper(sn)) WHERE archived_at IS NULL;

-- A team's task under a case: one team, one owner, an ETA with a reason on every change (E6 AC2).
CREATE SEQUENCE work_item_no;
CREATE TABLE work_item (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL,
  case_id       uuid NOT NULL,
  team          text NOT NULL CHECK (team IN ('ALG', 'PLT', 'FW', 'DEL', 'TST')),
  number        integer NOT NULL UNIQUE DEFAULT nextval('work_item_no'),
  title         text NOT NULL CHECK (btrim(title) <> ''),
  owner_id      uuid,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'in_progress', 'in_review',
                  'done', 'needs_info', 'rejected')),
  blocking      boolean NOT NULL DEFAULT true,
  eta           date,
  reject_reason text CHECK (btrim(reject_reason) <> ''),
  external_ref  text CHECK (btrim(external_ref) <> ''),
  created_by    uuid NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz,
  UNIQUE (id, client_id),
  FOREIGN KEY (case_id, client_id) REFERENCES support_case (id, client_id),
  CHECK ((status = 'rejected') = (reject_reason IS NOT NULL))
);
CREATE INDEX work_item_case ON work_item (case_id) WHERE archived_at IS NULL;
CREATE INDEX work_item_owner_open ON work_item (owner_id, eta) WHERE status NOT IN ('done', 'rejected');

-- Every ETA a work item had, with who set it and why; the first one may have no reason (case-rules "ETA").
CREATE TABLE work_item_eta (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  work_item_id uuid NOT NULL,
  eta          date NOT NULL,
  reason       text CHECK (btrim(reason) <> ''),
  set_by       uuid NOT NULL,
  set_at       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (work_item_id, client_id) REFERENCES work_item (id, client_id)
);
CREATE INDEX work_item_eta_item ON work_item_eta (work_item_id, set_at);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['support_case', 'case_device', 'work_item', 'work_item_eta'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO ocs_app USING (app.is_internal()) WITH CHECK (app.is_internal())',
                   t || '_internal', t);
    -- No DELETE: archive (SOP-DEL-02 "never delete").
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO ocs_app', t);
  END LOOP;
END $$;
-- The client reads its own client-visible cases and their devices; the client projection picks the columns.
CREATE POLICY support_case_client_read ON support_case FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'client' AND visibility = 'client' AND archived_at IS NULL
         AND client_id = ANY (app.client_ids()));
CREATE POLICY case_device_client_read ON case_device FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'client' AND client_id = ANY (app.client_ids())
         AND EXISTS (SELECT 1 FROM support_case c WHERE c.id = case_id AND c.visibility = 'client'));
GRANT USAGE ON SEQUENCE support_case_no, work_item_no TO ocs_app;
