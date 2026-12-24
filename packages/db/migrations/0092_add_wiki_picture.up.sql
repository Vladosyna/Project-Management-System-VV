-- 0092_add_wiki_picture — additive and reversible (ocs-db-migration); never edit once on main.
-- D-96: a picture an article of the wiki shows. The bytes lie in object storage, never inline (03 §7); a text names the
-- picture by its id. Added once and never changed: earlier versions of an article still show it. No client data. Internal only.
CREATE TABLE wiki_picture (
  id          uuid PRIMARY KEY,
  name        text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) <= 255),
  object_key  text NOT NULL UNIQUE CHECK (object_key ~ '^wiki/[0-9a-f-]{36}$'),
  sha256      text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes  integer NOT NULL CHECK (size_bytes > 0),
  mime_type   text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png')),
  added_by    uuid NOT NULL,
  added_at    timestamptz NOT NULL
);

ALTER TABLE wiki_picture ENABLE ROW LEVEL SECURITY;
CREATE POLICY wiki_picture_internal ON wiki_picture FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No UPDATE and no DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT ON wiki_picture TO ocs_app;
