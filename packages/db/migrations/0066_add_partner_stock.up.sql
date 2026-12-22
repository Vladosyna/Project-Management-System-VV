-- 0066_add_partner_stock — additive and reversible (ocs-db-migration); never edit once on main.
-- D-59 (approved 5 Dec, design/stock-check-and-store-plan.md §4.1): what an installer holds, as an append-only ledger. The
-- balance is the sum per partner and catalogue code; a mistake is corrected by an `adjusted` entry with its reason.
CREATE TABLE partner_stock_entry (
  id          uuid PRIMARY KEY,
  partner_id  uuid NOT NULL REFERENCES partner (id),
  item_code   text NOT NULL CHECK (btrim(item_code) <> ''),
  kind        text NOT NULL CHECK (kind IN ('in_transit', 'received', 'used', 'adjusted')),
  -- Received goods take their in_transit entry back with a negative one.
  quantity    integer NOT NULL CHECK (quantity <> 0),
  site_id     uuid REFERENCES site (id),
  shipment_id uuid REFERENCES shipment (id),
  reason      text,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'used' OR (quantity < 0 AND site_id IS NOT NULL)),
  CHECK (kind <> 'received' OR quantity > 0),
  CHECK (kind <> 'adjusted' OR (reason IS NOT NULL AND btrim(reason) <> ''))
);
CREATE INDEX partner_stock_entry_balance ON partner_stock_entry (partner_id, item_code);
ALTER TABLE partner_stock_entry ENABLE ROW LEVEL SECURITY;
CREATE POLICY partner_stock_entry_internal ON partner_stock_entry FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- Append-only: no UPDATE, no DELETE.
GRANT SELECT, INSERT ON partner_stock_entry TO ocs_app;

-- I11 (D-58): why goods are sent; spares and replacements ship separately from an installation.
ALTER TABLE shipment ADD COLUMN purpose text NOT NULL DEFAULT 'installation'
  CHECK (purpose IN ('installation', 'spares', 'replacement'));

-- I9 (D-58): a known issue of a batch, by the first characters of the SN or by the shipment it came in.
ALTER TABLE firmware_issue ADD COLUMN sn_prefix text CHECK (length(btrim(sn_prefix)) >= 3);
ALTER TABLE firmware_issue ADD COLUMN shipment_id uuid REFERENCES shipment (id);
