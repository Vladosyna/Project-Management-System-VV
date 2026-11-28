-- 0030_add_site_installation_agreed — additive and reversible (ocs-db-migration); never edit once on main.
-- R8 (D-44 (4)): the planned installation date is agreed with the market. NULL = not agreed yet; R8 alerts 20 days
-- before the planned date while it is NULL. A new planned date clears it (the command does that).
ALTER TABLE site ADD COLUMN installation_agreed_on date;
