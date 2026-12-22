-- Reverts 0063_add_form_reviewed_at.
ALTER TABLE form_request DROP COLUMN reviewed_at;
