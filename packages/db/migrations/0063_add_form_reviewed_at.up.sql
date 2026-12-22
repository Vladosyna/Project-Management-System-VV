-- 0063_add_form_reviewed_at — additive and reversible (ocs-db-migration); never edit once on main.
-- MI-6 (D-37 decision 5): when Vionvision last accepted the store's form. What the market changed after it is what has
-- to be checked again (R43). Null: never accepted.
ALTER TABLE form_request ADD COLUMN reviewed_at timestamptz;
