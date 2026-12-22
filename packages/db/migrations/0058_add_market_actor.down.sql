-- Reverts 0058_add_market_actor. The audit is never deleted: with market entries in it, the old check applies to new
-- rows only.
DROP POLICY form_answer_market_supersede ON form_answer;
DROP POLICY form_answer_market_insert ON form_answer;
DROP POLICY form_answer_market_read ON form_answer;
DROP POLICY form_field_market_read ON form_field;
DROP POLICY form_request_market_update ON form_request;
DROP POLICY form_request_market_read ON form_request;
DROP FUNCTION app.market_sites();
DROP FUNCTION app.market_scope();
DROP TABLE market_contributor;
ALTER TABLE audit_event DROP CONSTRAINT audit_event_actor_kind_check;
ALTER TABLE audit_event ADD CONSTRAINT audit_event_actor_kind_check
  CHECK (actor_kind IN ('staff', 'client', 'partner', 'system')) NOT VALID;
