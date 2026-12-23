-- Reverts 0077_ai_proposal_without_client. Fails while a proposal without a client exists: proposals are history.
ALTER TABLE ai_proposal DROP CONSTRAINT ai_proposal_store_has_client;
ALTER TABLE ai_proposal ALTER COLUMN client_id SET NOT NULL;
