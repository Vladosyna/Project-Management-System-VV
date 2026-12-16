-- 0046_add_platform_ticket — additive and reversible (ocs-db-migration); never edit a migration once it is on main.
-- D-65: tickets of the platform team's ticket centre, read into OCS. Internal only: clients have their own screen
-- (D-53). No contact name, phone or e-mail is stored (contract platform-tickets-api.md §3). category, priority and
-- status are their words, without a CHECK, so a new value on their side does not stop the sync.
CREATE TABLE platform_ticket (
  id                 uuid PRIMARY KEY,
  center             text NOT NULL CHECK (center IN ('eu')),
  external_id        text NOT NULL CHECK (btrim(external_id) <> ''),
  -- Set by a person in OCS, never by the sync; empty = not linked yet.
  client_id          uuid REFERENCES client (id),
  title              text NOT NULL,
  description        text,
  category           text,
  priority           text,
  status             text NOT NULL,
  platform_name      text,
  account_name       text,
  store_ref          text,
  store_name         text,
  store_code         text,
  device_sn          text,
  handler_name       text,
  reopen_count       integer NOT NULL DEFAULT 0,
  deadline           timestamptz,
  ticket_created_at  timestamptz NOT NULL,
  ticket_resolved_at timestamptz,
  ticket_closed_at   timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  archived_at        timestamptz,
  UNIQUE (center, external_id),
  -- Target of the link's composite key: a link can only name the ticket's own client.
  UNIQUE (id, client_id)
);
CREATE INDEX platform_ticket_client ON platform_ticket (client_id);

-- Many to many: a ticket concerns several projects, or a whole country of the client (site_id empty).
CREATE TABLE platform_ticket_link (
  id           uuid PRIMARY KEY,
  ticket_id    uuid NOT NULL REFERENCES platform_ticket (id),
  client_id    uuid NOT NULL REFERENCES client (id),
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  site_id      uuid,
  created_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz,
  -- Empty once archived, so a ticket put under the wrong client can be corrected after its links are archived.
  active_client_id uuid GENERATED ALWAYS AS (CASE WHEN archived_at IS NULL THEN client_id END) STORED,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  -- An active link's client must be the ticket's client (never another client's project).
  FOREIGN KEY (ticket_id, active_client_id) REFERENCES platform_ticket (id, client_id)
);
CREATE UNIQUE INDEX platform_ticket_link_active ON platform_ticket_link (ticket_id, country_code, site_id)
  NULLS NOT DISTINCT WHERE archived_at IS NULL;
CREATE INDEX platform_ticket_link_site ON platform_ticket_link (site_id) WHERE archived_at IS NULL;

-- When each centre was last read in full, and the last failure: the screen never shows old data as current.
CREATE TABLE platform_ticket_sync (
  center      text PRIMARY KEY CHECK (center IN ('eu')),
  last_ok_at  timestamptz,
  failed_at   timestamptz,
  error       text
);

ALTER TABLE platform_ticket ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_ticket_link ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_ticket_sync ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_ticket_internal ON platform_ticket FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY platform_ticket_link_internal ON platform_ticket_link FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY platform_ticket_sync_internal ON platform_ticket_sync FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive with archived_at (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON platform_ticket, platform_ticket_link, platform_ticket_sync TO ocs_app;
