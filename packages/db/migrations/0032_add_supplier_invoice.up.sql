-- 0032_add_supplier_invoice — additive and reversible (ocs-db-migration); never edit once on main.
-- E12 AC7 (P-05, P-07), R25: an installer's invoice for a job, checked against the approved quote, the visit outcome
-- and the supplier rules before the payment request (DingTalk OA reference). Money in the original currency and EUR
-- with the rate used, as for commercial records. From an AI agent it waits for a person. Internal only.
CREATE TABLE supplier_invoice (
  id              uuid PRIMARY KEY,
  client_id       uuid NOT NULL,
  site_id         uuid NOT NULL,
  job_id          uuid NOT NULL REFERENCES installer_job (id),
  partner_id      uuid NOT NULL REFERENCES partner (id),
  reference       text NOT NULL CHECK (btrim(reference) <> ''),
  invoice_date    date NOT NULL,
  amount          numeric(14, 2) NOT NULL CHECK (amount > 0),
  currency        text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  eur_amount      numeric(14, 2) NOT NULL,
  fx_rate         numeric(14, 6) NOT NULL CHECK (fx_rate > 0),
  fx_date         date NOT NULL,
  fx_source       text NOT NULL CHECK (fx_source IN ('manual', 'agent', 'ecb')),
  -- received → checked (matches quote and visit) or disputed (with a note) → payment requested (OA ref).
  status          text NOT NULL DEFAULT 'received'
                    CHECK (status IN ('received', 'checked', 'disputed', 'payment_requested')),
  check_note      text CHECK (btrim(check_note) <> ''),
  payment_ref     text CHECK (btrim(payment_ref) <> ''),
  source_ref      text,
  proposed_by     uuid NOT NULL,
  proposed_via    text NOT NULL CHECK (proposed_via IN ('web', 'ai')),
  confirmed_by    uuid,
  confirmed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  archived_at     timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((status = 'payment_requested') = (payment_ref IS NOT NULL)),
  CHECK (status <> 'disputed' OR check_note IS NOT NULL)
);
-- One active invoice per installer and invoice number.
CREATE UNIQUE INDEX supplier_invoice_reference ON supplier_invoice (partner_id, reference) WHERE archived_at IS NULL;
CREATE INDEX supplier_invoice_site ON supplier_invoice (site_id) WHERE archived_at IS NULL;

ALTER TABLE supplier_invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_internal ON supplier_invoice FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: archive (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON supplier_invoice TO ocs_app;
