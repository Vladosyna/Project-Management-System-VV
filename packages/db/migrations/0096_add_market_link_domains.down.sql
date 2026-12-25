-- Reverts 0096_add_market_link_domains.
ALTER TABLE market_link DROP COLUMN email_domains;
