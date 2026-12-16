-- E3, SOP-DEL-04 §1: installation schedule details for existing sites. RLS is internal only.
CREATE TABLE installation_schedule (
  site_id uuid PRIMARY KEY REFERENCES site (id),
  client_id uuid NOT NULL REFERENCES client (id),
  revision uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('confirmed', 'tentative', 'unscheduled', 'blocked')),
  date date,
  local_time text,
  owner text,
  installer text,
  next_step text,
  source text
);

ALTER TABLE installation_schedule ENABLE ROW LEVEL SECURITY;
CREATE POLICY installation_schedule_internal ON installation_schedule FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
GRANT SELECT, INSERT, UPDATE ON installation_schedule TO ocs_app;
