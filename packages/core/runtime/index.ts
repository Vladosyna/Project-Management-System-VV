// runtime — the composition root: database pools, kernel, permission checker, auth (protected).
// Apps (api, worker, mcp) start OCS only through createRuntime.
import {
  createAuthPool,
  createDatabase,
  dispatchOutbox as dispatch,
  migrateUp,
  type DispatchResult,
  type OutboxHandler,
} from '@ocs/db';

/** Scheduled jobs for the worker (P-05, pg-boss). */
export { startScheduledJobs } from '@ocs/db';
export type { JobScheduler, ScheduledJob } from '@ocs/db';
/** Integrations consume command events from the outbox (02-architecture). */
export { dispatchOutbox } from '@ocs/db';
export type { DispatchResult, OutboxEvent, OutboxHandler } from '@ocs/db';
/** D-33: every command and query, for the MCP server and the OpenAPI document. */
export { offeredOperations, operations, operationsFor } from './registry.ts';
export type { Operation, OperationInfo } from './registry.ts';
import { createKernel, systemActor, type Kernel } from '../kernel/index.ts';
import { createRoleChecker, EXTERNAL_ACCESS_ENABLED, MARKET_ACCESS_ENABLED } from '../permissions/index.ts';
import { createAuth, createIdentityService, type Auth, type IdentityService } from '../identity/index.ts';

export interface RuntimeConfig {
  /** PostgreSQL URL from the environment / secret store. The login role must be a member of ocs_app and ocs_auth. */
  readonly databaseUrl: string;
  readonly auth: {
    readonly secret: string;
    readonly baseURL: string;
    readonly clientIpHeader?: string | undefined;
  };
  readonly clock?: () => Date;
  /** Tests only: opens the market link before its security review (03-engineering-rules §7). */
  readonly marketAccess?: boolean;
  /** Tests only: opens the accounts of installers and clients before their security review. */
  readonly externalAccess?: boolean;
}

/** A health check answers quickly even when the database hangs. */
const DATABASE_READY_MS = 3000;

export interface Runtime {
  readonly kernel: Kernel;
  readonly auth: Auth;
  readonly identity: IdentityService;
  readonly baseURL: string;
  /** The market link (D-37) is open; off until its security review. */
  readonly marketAccess: boolean;
  /** Accounts of installers and clients (D-10) work; off until their security review. */
  readonly externalAccess: boolean;
  /** True when the database answers a query on the sign-in pool within 3 seconds (GET /api/health). */
  databaseReady(): Promise<boolean>;
  /** Integrations consume command events: runs the handlers once per pending event, as the system actor. */
  dispatchOutbox(
    via: string,
    handlers: Readonly<Record<string, OutboxHandler>>,
    options?: { batch?: number; maxAttempts?: number },
  ): Promise<DispatchResult>;
  close(): Promise<void>;
}

export function createRuntime(config: RuntimeConfig): Runtime {
  const database = createDatabase(config.databaseUrl);
  const authPool = createAuthPool(config.databaseUrl);
  const marketAccess = config.marketAccess ?? MARKET_ACCESS_ENABLED;
  const externalAccess = config.externalAccess ?? EXTERNAL_ACCESS_ENABLED;
  const kernel = createKernel({
    db: database.db,
    permissions: createRoleChecker({ externalAccess, marketAccess }),
    ...(config.clock ? { clock: config.clock } : {}),
  });
  const auth = createAuth({
    database: authPool,
    secret: config.auth.secret,
    baseURL: config.auth.baseURL,
    clientIpHeader: config.auth.clientIpHeader,
  });
  return {
    kernel,
    auth,
    identity: createIdentityService({ kernel, auth, db: database.db, authPool }),
    baseURL: config.auth.baseURL,
    marketAccess,
    externalAccess,
    databaseReady: async () => {
      let timer: NodeJS.Timeout | undefined;
      const late = new Promise<false>((resolve) => {
        timer = setTimeout(() => {
          resolve(false);
        }, DATABASE_READY_MS);
      });
      const answered = authPool.query('SELECT 1').then(
        () => true,
        () => false,
      );
      try {
        return await Promise.race([answered, late]);
      } finally {
        clearTimeout(timer);
      }
    },
    dispatchOutbox: (via, handlers, options = {}) => {
      const system = systemActor(via);
      return dispatch(
        database.db,
        { id: system.id, kind: 'system', clientIds: [], roles: [...system.roles] },
        handlers,
        { ...options, ...(config.clock ? { now: config.clock } : {}) },
      );
    },
    close: async () => {
      await database.close();
      await authPool.end();
    },
  };
}

/** Applies pending migrations (deploy step and tests). Returns the names applied. */
export async function migrateDatabase(databaseUrl: string): Promise<string[]> {
  const database = createDatabase(databaseUrl);
  try {
    return await migrateUp(database.pool);
  } finally {
    await database.close();
  }
}
