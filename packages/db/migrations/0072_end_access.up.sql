-- ADR-002 §5: users are never deleted; archiving ends access at once. Business code may set this one column, as staff;
-- names, e-mails, kinds and every credential stay out of its reach (0002).
GRANT UPDATE ("archivedAt") ON auth."user" TO ocs_app;
CREATE POLICY user_archive ON auth."user" FOR UPDATE TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
