// @ocs/worker — Background jobs (pg-boss): mail intake, DingTalk, device platform, alerts, AI agent.
// Public API for the other apps: the DHL Push adapter the API's webhook route uses (E14).
export { createDhlPush, fakeDhlPush, hookTokenMatches, readPush } from './adapters/dhl-tracking/index.ts';
export type { DhlPush } from './adapters/dhl-tracking/index.ts';
