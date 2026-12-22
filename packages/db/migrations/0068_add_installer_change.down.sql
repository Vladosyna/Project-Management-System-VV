-- Reverts 0068_add_installer_change. Complaints already opened stay as they are (NOT VALID): nothing is deleted.
ALTER TABLE support_case DROP CONSTRAINT support_case_type_check;
ALTER TABLE support_case ADD CONSTRAINT support_case_type_check CHECK (type IN ('bug', 'data', 'feature',
  'configuration', 'hardware', 'network', 'infrastructure', 'question', 'security')) NOT VALID;
DROP TABLE installer_change;
