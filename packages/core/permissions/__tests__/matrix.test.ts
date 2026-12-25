// Permission matrix suite (04-testing §3): every role × every registered permission, deny by default.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { roles, type Actor, type Role } from '@ocs/contracts';
import { registeredPermissions, type PermissionKey } from '../../kernel/index.ts';
import '../all.ts';
import {
  createRoleChecker,
  effectiveRoles,
  CLIENT_ACCESS_ENABLED,
  MARKET_ACCESS_ENABLED,
  PARTNER_ACCESS_ENABLED,
  renderPermissionMatrix,
} from '../index.ts';

const coreDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(coreDir, '../..');
const grants = registeredPermissions();
const checker = createRoleChecker();
const key = (k: string) => k as PermissionKey;

const kindOf = (role: Role): Actor['kind'] =>
  role === 'client' || role === 'partner' || role === 'market'
    ? role
    : role === 'system' || role === 'ai_agent'
      ? 'system'
      : 'staff';
const actorWith = (role: Role, kind = kindOf(role)): Actor => ({
  id: '00000000-0000-4000-8000-000000000001',
  kind,
  clientIds: [],
  roles: [role],
});

describe('registry', () => {
  it('every core module is loaded by permissions/all.ts', () => {
    const modules = readdirSync(coreDir).filter(
      (d) =>
        !d.startsWith('.') &&
        statSync(path.join(coreDir, d)).isDirectory() &&
        !['kernel', 'permissions', 'runtime', 'node_modules'].includes(d),
    );
    const all = readFileSync(path.join(coreDir, 'permissions/all.ts'), 'utf8');
    const missing = modules.filter((m) => !all.includes(`'../${m}/index.ts'`));
    expect(missing).toEqual([]);
  });

  it('docs/ocs/permission-matrix.md matches the code (run `pnpm gen:matrix` after changing a permission)', () => {
    const committed = readFileSync(path.join(repoRoot, 'docs/ocs/permission-matrix.md'), 'utf8');
    expect(committed).toBe(renderPermissionMatrix(grants));
  });

  it('has permissions to check', () => {
    expect(grants.length).toBeGreaterThan(0);
  });
});

describe('role × permission', () => {
  const internalRoles = roles.filter((r) => r !== 'client' && r !== 'partner' && r !== 'market');
  for (const grant of grants) {
    for (const role of internalRoles) {
      const expected = grant.roles.includes(role);
      it(`${role} ${expected ? 'may' : 'may not'} ${grant.key}`, () => {
        expect(checker.has(actorWith(role), key(grant.key))).toBe(expected);
      });
    }
  }
});

describe('guards', () => {
  it('every outside kind is switched off until its security review', () => {
    expect([CLIENT_ACCESS_ENABLED, PARTNER_ACCESS_ENABLED, MARKET_ACCESS_ENABLED]).toEqual([
      false,
      false,
      false,
    ]);
    for (const grant of grants) {
      expect(checker.has(actorWith('client'), key(grant.key))).toBe(false);
      expect(checker.has(actorWith('partner'), key(grant.key))).toBe(false);
      expect(checker.has(actorWith('market'), key(grant.key))).toBe(false);
    }
  });

  it('each outside kind has its own switch, which opens exactly its own grants and nobody else’s', () => {
    const kinds = ['client', 'partner', 'market'] as const;
    for (const on of kinds) {
      const open = createRoleChecker({ [`${on}Access`]: true });
      for (const grant of grants)
        for (const kind of kinds)
          expect(open.has(actorWith(kind), key(grant.key)), `${on} on: ${kind} ${grant.key}`).toBe(
            kind === on && grant.roles.includes(kind),
          );
    }
  });

  it('a role that does not fit the actor kind is ignored (a staff account cannot act as a client, or vice versa)', () => {
    expect(effectiveRoles({ ...actorWith('admin'), kind: 'client' }, { clientAccess: true })).toEqual([]);
    expect(effectiveRoles({ ...actorWith('client'), kind: 'staff' })).toEqual([]);
    expect(effectiveRoles({ ...actorWith('admin'), kind: 'system' })).toEqual([]);
    expect(effectiveRoles({ ...actorWith('ai_agent'), kind: 'staff' })).toEqual([]);
  });

  it('an unregistered key is denied to everyone', () => {
    for (const role of roles) expect(checker.has(actorWith(role), key('nobody.registered.this'))).toBe(false);
  });

  it('an actor without roles gets nothing', () => {
    expect(checker.has({ ...actorWith('admin'), roles: [] }, key('identity.user.invite'))).toBe(false);
  });
});
