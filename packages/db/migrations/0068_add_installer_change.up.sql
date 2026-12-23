-- 0068_add_installer_change — additive and reversible (ocs-db-migration); never edit once on main.
-- I2 (D-58): work an installer bills outside its approved quote (an extra day, a cancelled visit), with who pays for it and
-- the approval. Internal: no client, partner or market reads or writes it.
CREATE TABLE installer_change (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  site_id      uuid NOT NULL,
  partner_id   uuid NOT NULL REFERENCES partner (id),
  kind         text NOT NULL CHECK (kind IN ('extra_day', 'extra_visit', 'cancellation', 'scope', 'other')),
  description  text NOT NULL CHECK (btrim(description) <> ''),
  amount       numeric(14, 2) NOT NULL CHECK (amount > 0),
  currency     text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  fx_rate      numeric(14, 6) NOT NULL CHECK (fx_rate > 0),
  fx_date      date NOT NULL,
  eur_amount   numeric(14, 2) NOT NULL,
  -- Who asked for it or caused it, and what shows that.
  reason       text NOT NULL CHECK (btrim(reason) <> ''),
  source_ref   text,
  recorded_by  uuid NOT NULL,
  recorded_via text NOT NULL CHECK (recorded_via IN ('web', 'ai')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'refused')),
  payer        text CHECK (payer IN ('vionvision', 'client', 'installer')),
  decision_ref text,
  decided_by   uuid,
  decided_at   timestamptz,
  archived_at  timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  CHECK ((status = 'open') = (decided_by IS NULL) AND (status = 'open') = (decided_at IS NULL)),
  -- An approved change always says who pays.
  CHECK (status <> 'approved' OR payer IS NOT NULL)
);
CREATE INDEX installer_change_site ON installer_change (site_id) WHERE archived_at IS NULL;
ALTER TABLE installer_change ENABLE ROW LEVEL SECURITY;
CREATE POLICY installer_change_internal ON installer_change FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON installer_change TO ocs_app;

-- I5 (D-58): a client's complaint is its own type of case.
ALTER TABLE support_case DROP CONSTRAINT support_case_type_check;
ALTER TABLE support_case ADD CONSTRAINT support_case_type_check CHECK (type IN ('bug', 'data', 'feature',
  'configuration', 'hardware', 'network', 'infrastructure', 'question', 'security', 'complaint'));
