-- Reverts 0080_partner_account.
DROP FUNCTION app.partner_jobs();
DROP FUNCTION app.partner_id();
DROP TABLE partner_user;
ALTER TABLE auth.invitation DROP CONSTRAINT invitation_partner;
ALTER TABLE auth.invitation DROP COLUMN partner_id;
