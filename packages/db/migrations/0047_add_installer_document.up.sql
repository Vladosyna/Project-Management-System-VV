-- 0047_add_installer_document — additive and reversible (ocs-db-migration); never edit a migration once it is on main.
-- D-66: an installer's quote (plan) or invoice (fact) for one client × country, covering several stores, with lines
-- per store or common to the document. A store's share = its lines + common lines split equally (computed in core).
-- Internal only: partner names never reach a client (CLAUDE.md §3 rule 5). Amounts are invented in every test.
CREATE TABLE installer_document (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL REFERENCES client (id),
  country_code  text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  partner_id    uuid NOT NULL REFERENCES partner (id),
  kind          text NOT NULL CHECK (kind IN ('quote', 'invoice')),
  reference     text NOT NULL CHECK (btrim(reference) <> ''),
  document_date date NOT NULL,
  -- An invoice names the quote it settles (R42); a quote never does.
  quote_id      uuid,
  amount        numeric(14, 2) NOT NULL,
  currency      text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  eur_amount    numeric(14, 2) NOT NULL,
  fx_rate       numeric(14, 6) NOT NULL CHECK (fx_rate > 0),
  fx_date       date NOT NULL,
  fx_source     text NOT NULL CHECK (fx_source IN ('manual', 'agent', 'ecb')),
  -- Invoices only, as supplier_invoice (E12 AC7).
  status        text CHECK (status IN ('received', 'checked', 'disputed', 'payment_requested')),
  check_note    text,
  payment_ref   text,
  source_ref    text,
  proposed_by   uuid NOT NULL,
  proposed_via  text NOT NULL CHECK (proposed_via IN ('web', 'ai')),
  confirmed_by  uuid,
  confirmed_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz,
  UNIQUE (id, client_id),
  FOREIGN KEY (quote_id, client_id) REFERENCES installer_document (id, client_id),
  CHECK ((kind = 'invoice') = (status IS NOT NULL)),
  CHECK (kind = 'invoice' OR quote_id IS NULL)
);
CREATE UNIQUE INDEX installer_document_reference ON installer_document (partner_id, kind, reference)
  WHERE archived_at IS NULL;
CREATE INDEX installer_document_market ON installer_document (client_id, country_code) WHERE archived_at IS NULL;

-- The stores a document covers, with what happened there. Never another client's store (composite key).
CREATE TABLE installer_document_site (
  document_id  uuid NOT NULL,
  client_id    uuid NOT NULL,
  site_id      uuid NOT NULL,
  outcome      text CHECK (outcome IN ('done', 'skipped', 'partial')),
  PRIMARY KEY (document_id, site_id),
  FOREIGN KEY (document_id, client_id) REFERENCES installer_document (id, client_id),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);

-- A line names one of the document's stores, or none: common, split equally over the document's stores.
CREATE TABLE installer_document_line (
  id           uuid PRIMARY KEY,
  document_id  uuid NOT NULL,
  client_id    uuid NOT NULL,
  site_id      uuid,
  kind         text NOT NULL CHECK (kind IN ('unit', 'hour', 'travel', 'wasted_visit', 'extra', 'deduction')),
  description  text NOT NULL CHECK (btrim(description) <> ''),
  quantity     numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_price   numeric(14, 2) NOT NULL,
  -- quantity × unit price, signed: a deduction is negative, every other kind is not.
  amount       numeric(14, 2) NOT NULL CHECK ((kind = 'deduction') = (amount < 0) OR amount = 0),
  position     integer NOT NULL CHECK (position >= 0),
  FOREIGN KEY (document_id, client_id) REFERENCES installer_document (id, client_id),
  FOREIGN KEY (document_id, site_id) REFERENCES installer_document_site (document_id, site_id),
  UNIQUE (document_id, position)
);

ALTER TABLE installer_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE installer_document_site ENABLE ROW LEVEL SECURITY;
ALTER TABLE installer_document_line ENABLE ROW LEVEL SECURITY;
CREATE POLICY installer_document_internal ON installer_document FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY installer_document_site_internal ON installer_document_site FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
CREATE POLICY installer_document_line_internal ON installer_document_line FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE: a wrong document is archived and entered again (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON installer_document, installer_document_site, installer_document_line TO ocs_app;

-- The installer's original file belongs to its document (D-46 storage).
ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN ('site_proposal',
  'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other',
  'installer_document'));
