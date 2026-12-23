-- Reverts 0074_add_device_record. Files of the log stay as they are (NOT VALID): nothing is deleted.
ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN ('site_proposal',
  'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other',
  'installer_document')) NOT VALID;
DROP TABLE device_record;
