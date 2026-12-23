-- Reverts 0083_visit_files. Files of visits stay as they are (NOT VALID): nothing is deleted.
DROP POLICY stored_file_partner_archive ON stored_file;
DROP POLICY stored_file_partner_insert ON stored_file;
DROP POLICY stored_file_partner_read ON stored_file;
DROP FUNCTION app.partner_job_place(uuid);
DROP INDEX stored_file_installer_job;
ALTER TABLE stored_file DROP CONSTRAINT stored_file_uploaded_via_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_uploaded_via_check CHECK (uploaded_via IN (
  'web', 'ai', 'market_link', 'mail', 'dingtalk_audit')) NOT VALID;
ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN (
  'site_proposal', 'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other',
  'installer_document', 'device_record')) NOT VALID;
