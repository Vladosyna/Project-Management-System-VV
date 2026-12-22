-- 0049_add_client_quote_record — additive and reversible (ocs-db-migration); never edit once on main.
-- Vlad, 22 Dec (D-68, D-45 (1)): a quotation we issued to the client is a commercial record like the PO and the invoice:
-- number, date, amount, part of the work, one or more stores. Same table, same RLS (0022: internal only).
ALTER TABLE commercial_record DROP CONSTRAINT commercial_record_kind_check;
ALTER TABLE commercial_record ADD CONSTRAINT commercial_record_kind_check
  CHECK (kind IN ('client_quote', 'client_po', 'dpia', 'client_invoice', 'price_list'));
ALTER TABLE commercial_record DROP CONSTRAINT commercial_record_check;
ALTER TABLE commercial_record ADD CONSTRAINT commercial_record_check CHECK (
  (kind = 'client_quote' AND status = 'issued' AND reference IS NOT NULL AND amount IS NOT NULL) OR
  (kind = 'dpia' AND status IN ('pending', 'approved', 'rejected') AND amount IS NULL) OR
  (kind = 'client_invoice' AND status IN ('issued', 'paid') AND reference IS NOT NULL) OR
  (kind = 'client_po' AND status = 'received' AND reference IS NOT NULL) OR
  (kind = 'price_list' AND status = 'received' AND amount IS NOT NULL)
);
-- One active quotation per client and number; a revision under the same number archives the previous one first.
CREATE UNIQUE INDEX commercial_record_quote_reference ON commercial_record (client_id, reference)
  WHERE archived_at IS NULL AND kind = 'client_quote';
