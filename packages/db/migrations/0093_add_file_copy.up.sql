-- 0093_add_file_copy — additive and reversible (ocs-db-migration); never edit once on main.
-- D-97: once a project file is in its DingTalk folder, the copy OCS keeps is only a cache. One row per such file: when the
-- copy was last needed, what OCS found when it read the file back from DingTalk, and since when the copy is gone from the
-- server. No row: the copy is there and was not checked yet. The card (stored_file) and its key never change. Internal only.
CREATE TABLE file_copy (
  file_id     uuid PRIMARY KEY,
  client_id   uuid NOT NULL,
  -- When someone last opened the file in OCS.
  used_at     timestamptz,
  checked_at  timestamptz,
  -- same: the version OCS put there, byte for byte; changed: another version is there; damaged: other bytes; gone: not there.
  check_state text CHECK (check_state IN ('same', 'changed', 'damaged', 'gone')),
  -- The copy left the server; empty again once it was fetched back.
  removed_at  timestamptz,
  -- The proof for it (D-97): the hash of the file OCS had just read back from DingTalk.
  removed_sha256 text CHECK (removed_sha256 ~ '^[0-9a-f]{64}$'),
  FOREIGN KEY (file_id, client_id) REFERENCES stored_file (id, client_id),
  CHECK ((checked_at IS NULL) = (check_state IS NULL)),
  CONSTRAINT file_copy_removed_with_proof CHECK ((removed_at IS NULL) = (removed_sha256 IS NULL))
);

ALTER TABLE file_copy ENABLE ROW LEVEL SECURITY;
CREATE POLICY file_copy_internal ON file_copy FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON file_copy TO ocs_app;
