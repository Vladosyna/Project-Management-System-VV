-- 0040_add_project_note_and_feed_hide — additive and reversible (ocs-db-migration); never edit once on main.
-- D-57 (Vlad, 1 Dec). (2) Project notes: a separate block of current information on a project, kept with every edit;
-- each note and edit also shows in the feed in time order. A note is internal unless a person marks it for the client.
-- (3) The client sees the project feed, and staff can hide any item from the client: feed_client_hide records that,
-- and lifting the hide keeps the row (archive, never delete).
CREATE TABLE project_note (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  site_id     uuid NOT NULL,
  body        text NOT NULL CHECK (btrim(body) <> '' AND length(body) <= 5000),
  visibility  text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal', 'client')),
  created_by  uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (id, client_id),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);
CREATE INDEX project_note_site ON project_note (site_id) WHERE archived_at IS NULL;

-- Every save of a note, the first included: the history the block shows and the feed lists. Append only.
CREATE TABLE project_note_version (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  note_id     uuid NOT NULL,
  body        text NOT NULL CHECK (btrim(body) <> '' AND length(body) <= 5000),
  visibility  text NOT NULL CHECK (visibility IN ('internal', 'client')),
  edited_by   uuid NOT NULL,
  edited_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (note_id, client_id) REFERENCES project_note (id, client_id)
);
CREATE INDEX project_note_version_note ON project_note_version (note_id, edited_at);

-- A feed item a person hid from the client: its kind and id as the feed gives them. Lifted with lifted_at.
CREATE TABLE feed_client_hide (
  id          uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  site_id     uuid NOT NULL,
  item_kind   text NOT NULL CHECK (item_kind ~ '^[a-z_]{1,40}$'),
  item_id     uuid NOT NULL,
  reason      text CHECK (btrim(reason) <> '' AND length(reason) <= 500),
  hidden_by   uuid NOT NULL,
  hidden_at   timestamptz NOT NULL DEFAULT now(),
  lifted_by   uuid,
  lifted_at   timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((lifted_by IS NULL) = (lifted_at IS NULL))
);
CREATE UNIQUE INDEX feed_client_hide_active ON feed_client_hide (item_kind, item_id) WHERE lifted_at IS NULL;
CREATE INDEX feed_client_hide_site ON feed_client_hide (site_id) WHERE lifted_at IS NULL;

ALTER TABLE project_note ENABLE ROW LEVEL SECURITY;
CREATE POLICY project_note_internal ON project_note FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY project_note_client_read ON project_note FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'client' AND visibility = 'client' AND archived_at IS NULL
         AND client_id = ANY (app.client_ids()));
GRANT SELECT, INSERT, UPDATE ON project_note TO ocs_app;

-- The history is staff only: an edit may have been internal before the note was shown to the client.
ALTER TABLE project_note_version ENABLE ROW LEVEL SECURITY;
CREATE POLICY project_note_version_internal ON project_note_version FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT ON project_note_version TO ocs_app;

-- A client reads the active hides of its own client, so its feed can leave those items out; it never writes them.
ALTER TABLE feed_client_hide ENABLE ROW LEVEL SECURITY;
CREATE POLICY feed_client_hide_internal ON feed_client_hide FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY feed_client_hide_client_read ON feed_client_hide FOR SELECT TO ocs_app
  USING (app.actor_kind() = 'client' AND lifted_at IS NULL AND client_id = ANY (app.client_ids()));
-- A hide is lifted, never deleted; only the lift columns change.
GRANT SELECT, INSERT ON feed_client_hide TO ocs_app;
GRANT UPDATE (lifted_by, lifted_at) ON feed_client_hide TO ocs_app;
