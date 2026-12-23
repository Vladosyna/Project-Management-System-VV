// identity repository — the only place in this module that touches tables.
import {
  agentToken,
  and,
  authUser,
  desc,
  eq,
  inActorTransaction,
  invitation,
  isNull,
  partner,
  partnerUser,
  sql,
  userRole,
  type createAuthPool,
  type Db,
  type Tx,
} from '@ocs/db';
import type { Actor, Role } from '@ocs/contracts';
import { systemActor } from '../kernel/index.ts';

/** The pool better-auth runs on (role ocs_auth, schema auth). */
export type AuthPool = ReturnType<typeof createAuthPool>;

export type InvitationRow = typeof invitation.$inferSelect;
export type UserRow = Pick<
  typeof authUser.$inferSelect,
  'id' | 'name' | 'email' | 'kind' | 'archivedAt' | 'twoFactorEnabled'
>;

const userColumns = {
  id: authUser.id,
  name: authUser.name,
  email: authUser.email,
  kind: authUser.kind,
  archivedAt: authUser.archivedAt,
  twoFactorEnabled: authUser.twoFactorEnabled,
};

export async function insertInvitation(tx: Tx, row: typeof invitation.$inferInsert): Promise<void> {
  await tx.insert(invitation).values(row);
}

export async function findOpenInvitationByTokenHash(
  tx: Tx,
  tokenHash: string,
): Promise<InvitationRow | undefined> {
  const rows = await tx
    .select()
    .from(invitation)
    .where(
      and(eq(invitation.tokenHash, tokenHash), isNull(invitation.acceptedAt), isNull(invitation.revokedAt)),
    );
  return rows[0];
}

export async function findInvitation(tx: Tx, id: string): Promise<InvitationRow | undefined> {
  return (await tx.select().from(invitation).where(eq(invitation.id, id)))[0];
}

export async function findOpenInvitationForEmail(tx: Tx, email: string): Promise<InvitationRow | undefined> {
  const rows = await tx
    .select()
    .from(invitation)
    .where(
      and(
        sql`lower(${invitation.email}) = lower(${email})`,
        isNull(invitation.acceptedAt),
        isNull(invitation.revokedAt),
      ),
    );
  return rows[0];
}

export async function markInvitationAccepted(tx: Tx, id: string, userId: string, at: Date): Promise<void> {
  await tx.update(invitation).set({ acceptedAt: at, acceptedUserId: userId }).where(eq(invitation.id, id));
}

export async function isActivePartner(tx: Tx, id: string): Promise<boolean> {
  const found = await tx
    .select({ id: partner.id })
    .from(partner)
    .where(and(eq(partner.id, id), isNull(partner.archivedAt)));
  return found.length > 0;
}

export async function insertPartnerUser(tx: Tx, row: typeof partnerUser.$inferInsert): Promise<void> {
  await tx.insert(partnerUser).values(row);
}

export async function findUserByEmail(tx: Tx, email: string): Promise<UserRow | undefined> {
  return (
    await tx
      .select(userColumns)
      .from(authUser)
      .where(sql`lower(${authUser.email}) = lower(${email})`)
  )[0];
}

export async function findUser(tx: Tx, id: string): Promise<UserRow | undefined> {
  return (await tx.select(userColumns).from(authUser).where(eq(authUser.id, id)))[0];
}

export async function countUsers(tx: Tx): Promise<number> {
  const rows = await tx.select({ n: sql<number>`count(*)::int` }).from(authUser);
  return rows[0]?.n ?? 0;
}

export async function grantRoles(
  tx: Tx,
  rows: { id: string; userId: string; role: Role; grantedBy: string; grantedAt: Date }[],
): Promise<void> {
  if (rows.length > 0) await tx.insert(userRole).values(rows);
}

export async function activeRoles(tx: Tx, userId: string): Promise<Role[]> {
  const rows = await tx
    .select({ role: userRole.role })
    .from(userRole)
    .where(and(eq(userRole.userId, userId), isNull(userRole.revokedAt)));
  return rows.map((r) => r.role as Role).sort();
}

/**
 * The actor behind a signed-in user: kind and active roles. Runs before any actor exists, so it reads as
 * the system actor. Archived users resolve to undefined. External users carry no client ids until the
 * client portal (V1.1) links them to clients.
 */
export async function loadActor(db: Db, userId: string): Promise<Actor | undefined> {
  return inActorTransaction(
    db,
    systemActor('identity'),
    async (tx) => {
      const user = await findUser(tx, userId);
      if (!user || user.archivedAt) return undefined;
      return { id: user.id, kind: user.kind, clientIds: [], roles: await activeRoles(tx, userId) };
    },
    { readOnly: true },
  );
}

// D-61: personal agent tokens. Business code reads them through RLS (own rows only) and never the hash column.
export type AgentTokenRow = Omit<typeof agentToken.$inferSelect, 'tokenHash'>;
const agentTokenColumns = {
  id: agentToken.id,
  userId: agentToken.userId,
  name: agentToken.name,
  hint: agentToken.hint,
  createdAt: agentToken.createdAt,
  expiresAt: agentToken.expiresAt,
  revokedAt: agentToken.revokedAt,
  lastUsedAt: agentToken.lastUsedAt,
};

export async function insertAgentToken(tx: Tx, row: typeof agentToken.$inferInsert): Promise<void> {
  await tx.insert(agentToken).values(row);
}

export async function listAgentTokens(tx: Tx, userId: string): Promise<AgentTokenRow[]> {
  return tx
    .select(agentTokenColumns)
    .from(agentToken)
    .where(eq(agentToken.userId, userId))
    .orderBy(desc(agentToken.createdAt));
}

export async function findAgentToken(tx: Tx, id: string): Promise<AgentTokenRow | undefined> {
  return (await tx.select(agentTokenColumns).from(agentToken).where(eq(agentToken.id, id)))[0];
}

export async function markAgentTokenRevoked(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(agentToken).set({ revokedAt: at }).where(eq(agentToken.id, id));
}

/**
 * The token check, before any actor exists: on the auth pool (role ocs_auth), find a live token by its hash and
 * record its use in one statement. Returns the person, or undefined when unknown, revoked or expired.
 */
export async function useAgentToken(
  pool: AuthPool,
  tokenHash: string,
): Promise<{ userId: string; name: string } | undefined> {
  const r = await pool.query<{ user_id: string; name: string }>(
    `UPDATE auth.agent_token SET last_used_at = now()
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
      RETURNING user_id, name`,
    [tokenHash],
  );
  const row = r.rows[0];
  return row ? { userId: row.user_id, name: row.name } : undefined;
}

// Role changes by an admin: grants are never deleted, a removed role gets revoked_at.
export async function revokeRoles(tx: Tx, userId: string, roles: readonly Role[], at: Date): Promise<void> {
  for (const role of roles) {
    await tx
      .update(userRole)
      .set({ revokedAt: at })
      .where(and(eq(userRole.userId, userId), eq(userRole.role, role), isNull(userRole.revokedAt)));
  }
}

export async function countActiveRole(tx: Tx, role: Role): Promise<number> {
  const rows = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(userRole)
    .innerJoin(authUser, eq(authUser.id, userRole.userId))
    .where(and(eq(userRole.role, role), isNull(userRole.revokedAt), isNull(authUser.archivedAt)));
  return rows[0]?.n ?? 0;
}

export async function listUsers(tx: Tx): Promise<(UserRow & { roles: Role[]; company: string | null })[]> {
  const users = await tx.select(userColumns).from(authUser).orderBy(authUser.name);
  const grants = await tx
    .select({ userId: userRole.userId, role: userRole.role })
    .from(userRole)
    .where(isNull(userRole.revokedAt));
  const companies = await tx
    .select({ userId: partnerUser.userId, name: partner.realName })
    .from(partnerUser)
    .innerJoin(partner, eq(partner.id, partnerUser.partnerId));
  return users.map((u) => ({
    ...u,
    company: companies.find((c) => c.userId === u.id)?.name ?? null,
    roles: grants
      .filter((g) => g.userId === u.id)
      .map((g) => g.role as Role)
      .sort(),
  }));
}

/** ADR-002 §5: the one user column business code may change (0072). */
export async function setUserArchived(tx: Tx, id: string, at: Date | null): Promise<void> {
  await tx.update(authUser).set({ archivedAt: at }).where(eq(authUser.id, id));
}

export async function revokeInvitation(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(invitation).set({ revokedAt: at }).where(eq(invitation.id, id));
}
