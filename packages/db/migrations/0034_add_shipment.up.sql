-- 0034_add_shipment — additive and reversible (ocs-db-migration); never edit once on main.
-- E14 (D-34 N3, V1 minimal): a shipment for one store or a batch, with carrier, AWB, declared value (the actual sales
-- price), consignee, status and ETA, and the devices in it by SN. New shipments from mails are AI proposals a person
-- confirms; status and ETA updates from carrier mails or tracking are automatic (trust: automatic). R2 (not received
-- 3 days after ETA) and R28 (held in customs) read it. Internal only.
CREATE TABLE shipment (
  id              uuid PRIMARY KEY,
  client_id       uuid NOT NULL REFERENCES client (id),
  country_code    text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  carrier         text NOT NULL CHECK (btrim(carrier) <> ''),
  awb             text NOT NULL CHECK (btrim(awb) <> ''),
  declared_amount numeric(14, 2) CHECK (declared_amount > 0),
  declared_currency text CHECK (declared_currency ~ '^[A-Z]{3}$'),
  -- Consignee: a person at the market or Vionvision staff (never a departed one: checked by the command, R33).
  consignee       text NOT NULL CHECK (btrim(consignee) <> ''),
  status          text NOT NULL DEFAULT 'planned'
                    CHECK (status IN ('planned', 'in_transit', 'customs_hold', 'delivered', 'returned', 'lost')),
  eta             date,
  delivered_on    date,
  customs_issue   text CHECK (btrim(customs_issue) <> ''),
  status_source   text CHECK (status_source IN ('manual', 'mail', 'tracking')),
  status_at       timestamptz,
  source_ref      text,
  proposed_by     uuid NOT NULL,
  proposed_via    text NOT NULL CHECK (proposed_via IN ('web', 'ai')),
  confirmed_by    uuid,
  confirmed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  archived_at     timestamptz,
  UNIQUE (id, client_id),
  CHECK ((declared_amount IS NULL) = (declared_currency IS NULL)),
  CHECK ((status = 'delivered') = (delivered_on IS NOT NULL))
);
CREATE UNIQUE INDEX shipment_awb ON shipment (carrier, awb) WHERE archived_at IS NULL;
CREATE INDEX shipment_open ON shipment (status, eta) WHERE archived_at IS NULL;

-- The stores a shipment serves, and the devices in it (by SN; a device record may not exist yet).
CREATE TABLE shipment_item (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  shipment_id  uuid NOT NULL,
  site_id      uuid NOT NULL,
  sn           text CHECK (btrim(sn) <> ''),
  model        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz,
  FOREIGN KEY (shipment_id, client_id) REFERENCES shipment (id, client_id),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);
-- An SN is in one active shipment item at a time.
CREATE UNIQUE INDEX shipment_item_sn ON shipment_item (upper(sn)) WHERE archived_at IS NULL AND sn IS NOT NULL;
CREATE INDEX shipment_item_shipment ON shipment_item (shipment_id) WHERE archived_at IS NULL;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['shipment', 'shipment_item'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO ocs_app USING (app.is_internal()) WITH CHECK (app.is_internal())',
                   t || '_internal', t);
    -- No DELETE: archive (SOP-DEL-02 "never delete").
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO ocs_app', t);
  END LOOP;
END $$;
