-- 0096_add_market_link_domains — additive and reversible (ocs-db-migration); never edit once on main.
-- D-99: a market link names the e-mail domains whose people may sign in through it. Empty: nobody (deny by default).
-- Set when the link is issued; like its scope and expiry it never changes (no UPDATE grant, 0057).
ALTER TABLE market_link
  ADD COLUMN email_domains text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT market_link_email_domains CHECK (
    cardinality(email_domains) <= 10
    AND array_position(email_domains, NULL) IS NULL
    AND (cardinality(email_domains) = 0
         OR array_to_string(email_domains, ',') ~ '^[a-z0-9.-]+\.[a-z0-9-]+(,[a-z0-9.-]+\.[a-z0-9-]+)*$'));
