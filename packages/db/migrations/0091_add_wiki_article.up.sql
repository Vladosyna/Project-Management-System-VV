-- 0091_add_wiki_article — additive and reversible (ocs-db-migration); never edit once on main.
-- D-96 (D-55): the internal wiki. An article has one title in force; its text lives in versions, one per save, that are
-- never changed: who wrote what and when stays readable, and an earlier text can be saved again. No client data.
-- Internal only.
CREATE TABLE wiki_article (
  id           uuid PRIMARY KEY,
  title        text NOT NULL CHECK (title = btrim(title) AND char_length(title) BETWEEN 2 AND 120 AND title !~ '[][|\n]'),
  -- The version in force.
  version      integer NOT NULL CHECK (version > 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
-- A link names the title: two articles may not share one.
CREATE UNIQUE INDEX wiki_article_title ON wiki_article (lower(title)) WHERE archived_at IS NULL;

CREATE TABLE wiki_article_version (
  article_id    uuid NOT NULL REFERENCES wiki_article (id),
  version       integer NOT NULL CHECK (version > 0),
  title         text NOT NULL,
  section       text NOT NULL CHECK (section IN ('devices', 'platform', 'installation', 'processes', 'countries')),
  -- The device model the article is about: its answers of the capability matrix are shown in it.
  device_model  text CHECK (btrim(device_model) <> ''),
  body          text NOT NULL CHECK (btrim(body) <> '' AND char_length(body) <= 100000),
  -- What changed, in a few words; the first version needs none.
  summary       text CHECK (btrim(summary) <> ''),
  saved_by      uuid NOT NULL,
  saved_at      timestamptz NOT NULL,
  PRIMARY KEY (article_id, version),
  CHECK (version = 1 OR summary IS NOT NULL)
);

ALTER TABLE wiki_article ENABLE ROW LEVEL SECURITY;
CREATE POLICY wiki_article_internal ON wiki_article FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
ALTER TABLE wiki_article_version ENABLE ROW LEVEL SECURITY;
CREATE POLICY wiki_article_version_internal ON wiki_article_version FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete"), and a version is never changed.
GRANT SELECT, INSERT, UPDATE ON wiki_article TO ocs_app;
GRANT SELECT, INSERT ON wiki_article_version TO ocs_app;
