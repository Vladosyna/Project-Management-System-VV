-- 0034_add_shipment (shipments, device codes, device movements) — additive and reversible (ocs-db-migration); never edit once on main.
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

-- The code printed on a sensor or its box is not always the SN the device reports (Vlad, 28 Nov): one row maps a
-- printed label code to the device SN, from the factory list or entered by a person. Global (devices exist before
-- any client), internal only.
CREATE TABLE device_code (
  label_code   text NOT NULL CHECK (btrim(label_code) <> ''),
  sn           text NOT NULL CHECK (btrim(sn) <> ''),
  model        text,
  source       text NOT NULL CHECK (source IN ('factory_list', 'manual', 'scan')),
  created_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
CREATE UNIQUE INDEX device_code_label ON device_code (upper(label_code)) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX device_code_sn ON device_code (upper(sn)) WHERE archived_at IS NULL;

-- Every scan or move of a device, in order: where it went and why. The latest row says where the device is now.
-- client_id / site_id / shipment_id are empty while the device is in the warehouse. Internal only.
CREATE TABLE device_movement (
  id            uuid PRIMARY KEY,
  sn            text NOT NULL CHECK (btrim(sn) <> ''),
  scanned_code  text,
  purpose       text NOT NULL CHECK (purpose IN ('warehouse_in', 'shipment', 'installer_issue', 'installation',
                  'replacement_out', 'replacement_in', 'return')),
  client_id     uuid REFERENCES client (id),
  site_id       uuid,
  shipment_id   uuid,
  note          text CHECK (btrim(note) <> ''),
  recorded_by   uuid NOT NULL,
  recorded_via  text NOT NULL CHECK (recorded_via IN ('scan', 'web', 'import', 'ai')),
  recorded_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id),
  FOREIGN KEY (shipment_id, client_id) REFERENCES shipment (id, client_id),
  CHECK (site_id IS NULL OR client_id IS NOT NULL),
  CHECK (purpose NOT IN ('shipment') OR shipment_id IS NOT NULL),
  CHECK (purpose NOT IN ('installation', 'replacement_out', 'replacement_in') OR site_id IS NOT NULL)
);
CREATE INDEX device_movement_sn ON device_movement (upper(sn), recorded_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['shipment', 'shipment_item', 'device_code', 'device_movement'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO ocs_app USING (app.is_internal()) WITH CHECK (app.is_internal())',
                   t || '_internal', t);
    -- No DELETE: archive (SOP-DEL-02 "never delete").
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO ocs_app', t);
  END LOOP;
END $$;
