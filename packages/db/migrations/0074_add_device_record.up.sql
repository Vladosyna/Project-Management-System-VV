-- 0074_add_device_record — additive and reversible (ocs-db-migration); never edit once on main.
-- D-76: the log of one device: what was calibrated, tested or seen on it, when and by whom. Photos and files belong to an
-- entry through stored_file. By serial number, so the log stays with a device that moves. Internal only.
CREATE TABLE device_record (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL,
  site_id      uuid NOT NULL,
  sn           text NOT NULL CHECK (btrim(sn) <> ''),
  kind         text NOT NULL CHECK (kind IN ('calibration', 'accuracy', 'observation')),
  -- When it was done on the device, not when it was typed in.
  happened_at  timestamptz NOT NULL,
  note         text NOT NULL CHECK (btrim(note) <> ''),
  recorded_by  uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz,
  FOREIGN KEY (site_id, client_id) REFERENCES site (id, client_id)
);
CREATE INDEX device_record_sn ON device_record (lower(sn), happened_at) WHERE archived_at IS NULL;
ALTER TABLE device_record ENABLE ROW LEVEL SECURITY;
CREATE POLICY device_record_internal ON device_record FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- No DELETE (SOP-DEL-02 "never delete").
GRANT SELECT, INSERT, UPDATE ON device_record TO ocs_app;

ALTER TABLE stored_file DROP CONSTRAINT stored_file_owner_type_check;
ALTER TABLE stored_file ADD CONSTRAINT stored_file_owner_type_check CHECK (owner_type IN ('site_proposal',
  'commercial_record', 'client_quotation', 'country_compliance', 'form_request', 'form_answer', 'drawing', 'other',
  'installer_document', 'device_record'));
