-- Reverts 0062_add_market_submission.
DROP POLICY form_comment_market_insert ON form_comment;
DROP POLICY form_comment_market_read ON form_comment;
DROP POLICY form_revision_market_insert ON form_revision;
