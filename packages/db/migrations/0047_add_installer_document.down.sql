-- Reverts 0047_add_installer_document.
ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN ('site_proposal',
  'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other'));
DROP TABLE installer_document_line;
DROP TABLE installer_document_site;
DROP TABLE installer_document;
