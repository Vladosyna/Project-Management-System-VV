-- 0086_add_network_access — additive and reversible (ocs-db-migration); never edit once on main.
-- I10: what a store's firewall must let the sensors reach. The addresses are internal to the company: they are entered in
-- OCS and are never in the code. Internal only; a person passes on the lines of one store.
CREATE TABLE network_endpoint (
  id          uuid PRIMARY KEY,
  platform    text NOT NULL CHECK (platform IN ('mall', 'store', 'footfall')),
  region      text NOT NULL CHECK (length(btrim(region)) BETWEEN 1 AND 60),
  -- data: where the counts go; control: where the device is registered and managed.
  purpose     text NOT NULL CHECK (purpose IN ('data', 'control')),
  hosts       text[] NOT NULL CHECK (cardinality(hosts) BETWEEN 1 AND 10),
  ip          inet NOT NULL,
  -- The plain HTTP upload ports are not given to clients (Vlad, 24 Dec): 60806, 60807, 60808.
  ports       integer[] NOT NULL CHECK (
    cardinality(ports) BETWEEN 1 AND 20
    AND 1 <= ALL (ports) AND 65535 >= ALL (ports)
    AND NOT ports && ARRAY[60806, 60807, 60808]
  ),
  note        text CHECK (length(btrim(note)) BETWEEN 1 AND 500),
  recorded_by uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
-- One line in force per platform, region, purpose and address; another one replaces it.
CREATE UNIQUE INDEX network_endpoint_line ON network_endpoint (platform, lower(region), purpose, ip)
  WHERE archived_at IS NULL;

-- Which platform and region a client's stores in a country report to.
CREATE TABLE client_network (
  id           uuid PRIMARY KEY,
  client_id    uuid NOT NULL REFERENCES client (id),
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  platform     text NOT NULL CHECK (platform IN ('mall', 'store', 'footfall')),
  region       text NOT NULL CHECK (length(btrim(region)) BETWEEN 1 AND 60),
  set_by       uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
CREATE UNIQUE INDEX client_network_one ON client_network (client_id, country_code) WHERE archived_at IS NULL;

ALTER TABLE network_endpoint ENABLE ROW LEVEL SECURITY;
CREATE POLICY network_endpoint_internal ON network_endpoint FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
ALTER TABLE client_network ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_network_internal ON client_network FOR ALL TO ocs_app
  USING (app.is_internal()) WITH CHECK (app.is_internal());
-- A line is replaced, never changed or deleted: only its end is written.
GRANT SELECT, INSERT, UPDATE (archived_at) ON network_endpoint, client_network TO ocs_app;
