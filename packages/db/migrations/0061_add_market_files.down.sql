-- Reverts 0061_add_market_files.
DROP POLICY stored_file_market_archive ON stored_file;
DROP POLICY stored_file_market_insert ON stored_file;
DROP POLICY stored_file_market_read ON stored_file;
ALTER TABLE stored_file DROP CONSTRAINT stored_file_field_of_form;
ALTER TABLE stored_file DROP COLUMN field_id;
