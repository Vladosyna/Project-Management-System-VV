// Role-based permission checker (deny by default). Protected module.
import { type externalRoles, staffRoles, systemRoles, type Actor, type Role } from '@ocs/contracts';
import { grantOf, type PermissionChecker, type PermissionKey } from '../kernel/index.ts';

/**
 * Each kind of outside person has its own switch and no permission at all while it is off. Turning one on needs the
 * independent security review of its scope (03-engineering-rules §7) and is an architect-role change with a
 * decisions-log entry. This one: people of a client (client portal, V1.1; no screens yet).
 */
export const CLIENT_ACCESS_ENABLED = false;
/** Installers with their own account (D-83): their visits, photos and scanned cameras. */
export const PARTNER_ACCESS_ENABLED = false;
/**
 * The market link alone (D-37): a named person fills their own country's forms. Its security review is the audit of
 * 1 Jan 2027 (D-102); off until the host items of the runbook are done. Turning it on is an architect-role change with a decisions-log entry.
 */
export const MARKET_ACCESS_ENABLED = false;

export interface AccessOptions {
  readonly clientAccess?: boolean;
  readonly partnerAccess?: boolean;
  readonly marketAccess?: boolean;
}
const ACCESS: AccessOptions = {
  clientAccess: CLIENT_ACCESS_ENABLED,
  partnerAccess: PARTNER_ACCESS_ENABLED,
  marketAccess: MARKET_ACCESS_ENABLED,
};

const rolesForKind: Record<Actor['kind'], readonly Role[]> = {
  staff: staffRoles,
  client: ['client'],
  partner: ['partner'],
  market: ['market'],
  system: systemRoles,
};

/** The actor's roles that are valid for its kind — a staff account can never act as a client, and so on. */
export function effectiveRoles(actor: Actor, options: AccessOptions = ACCESS): Role[] {
  const open: Record<(typeof externalRoles)[number], boolean | undefined> = {
    client: options.clientAccess,
    partner: options.partnerAccess,
    market: options.marketAccess,
  };
  if (actor.kind in open && open[actor.kind as keyof typeof open] !== true) return [];
  const allowed = rolesForKind[actor.kind];
  return actor.roles.filter((r) => allowed.includes(r));
}

export function createRoleChecker(options: AccessOptions = ACCESS): PermissionChecker {
  return {
    has(actor: Actor, key: PermissionKey): boolean {
      const grant = grantOf(key);
      if (!grant) return false;
      return effectiveRoles(actor, options).some((r) => grant.roles.includes(r));
    },
  };
}
