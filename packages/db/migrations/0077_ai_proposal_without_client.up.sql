-- 0077_ai_proposal_without_client — additive and reversible (ocs-db-migration); never edit once on main.
-- Vlad, 23 Dec: every form can be proposed by an AI agent. Some are about no client: a list of device codes, a form
-- template for all, a person who leaves. A proposal on a store still names its client; the row stays internal (RLS).
ALTER TABLE ai_proposal ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE ai_proposal ADD CONSTRAINT ai_proposal_store_has_client CHECK (site_id IS NULL OR client_id IS NOT NULL);
