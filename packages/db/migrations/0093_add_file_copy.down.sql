-- Reverts 0093_add_file_copy. Refused while a copy is away from the server: without this table OCS would not know to fetch it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM file_copy WHERE removed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'fetch the removed copies back from DingTalk first (file_copy.removed_at)';
  END IF;
END $$;
DROP TABLE file_copy;
