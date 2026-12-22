-- Reverts 0049_add_client_quote_record. Fails while a client quotation is recorded: business records are never deleted.
DROP INDEX commercial_record_quote_reference;
ALTER TABLE commercial_record DROP CONSTRAINT commercial_record_check;
ALTER TABLE commercial_record ADD CONSTRAINT commercial_record_check CHECK (
  (kind = 'dpia' AND status IN ('pending', 'approved', 'rejected') AND amount IS NULL) OR
  (kind = 'client_invoice' AND status IN ('issued', 'paid') AND reference IS NOT NULL) OR
  (kind = 'client_po' AND status = 'received' AND reference IS NOT NULL) OR
  (kind = 'price_list' AND status = 'received' AND amount IS NOT NULL)
);
ALTER TABLE commercial_record DROP CONSTRAINT commercial_record_kind_check;
ALTER TABLE commercial_record ADD CONSTRAINT commercial_record_kind_check
  CHECK (kind IN ('client_po', 'dpia', 'client_invoice', 'price_list'));
