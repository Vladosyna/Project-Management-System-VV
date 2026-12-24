-- 0090_add_case_mail_file — additive and reversible (ocs-db-migration); never edit once on main.
-- D-95: a file that came with a letter of the case mailbox, kept in object storage, never inline (03 §7). Only a file of an
-- accepted type that the virus scan passed has a row; of any other the letter keeps the name (case_mail.attachment_names).
-- No client_id of its own: a letter in the inbox has no client yet, and the file always belongs where its letter does.
-- Internal only, like the letter. What came is never changed and never deleted.
CREATE TABLE case_mail_file (
  id          uuid PRIMARY KEY,
  mail_id     uuid NOT NULL REFERENCES case_mail (id),
  -- Which of the letter's attachment_names it is, from 0.
  position    integer NOT NULL CHECK (position BETWEEN 0 AND 99),
  object_key  text NOT NULL UNIQUE CHECK (object_key ~ '^mail/[0-9a-f]{64}/[0-9]{1,2}-[0-9a-f]{64}$'),
  sha256      text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes  bigint NOT NULL CHECK (size_bytes > 0),
  mime_type   text NOT NULL CHECK (btrim(mime_type) <> ''),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mail_id, position)
);

ALTER TABLE case_mail_file ENABLE ROW LEVEL SECURITY;
CREATE POLICY case_mail_file_internal ON case_mail_file FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT ON case_mail_file TO ocs_app;
