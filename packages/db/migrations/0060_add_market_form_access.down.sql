-- Reverts 0060_add_market_form_access.
DROP FUNCTION app.market_settings();
DROP POLICY form_template_market_read ON form_template;
