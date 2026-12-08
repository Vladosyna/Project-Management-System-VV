// Flows that span better-auth and the kernel. Each step that changes business data is an audited command.
import { APIError } from 'better-auth/api';
import { AcceptInvitationRequest, type Actor } from '@ocs/contracts';
import { NotFound, systemActor, ValidationFailed, type Kernel } from '../kernel/index.ts';
import { invitationScope, type Auth } from './auth.ts';
import { acceptInvitation } from './commands/accept-invitation.ts';
import { revokeAgent } from './commands/revoke-agent.ts';
import { invitationByToken } from './queries/invitation-by-token.ts';
import { hashAgentToken, isAgentToken } from './agent-token.ts';
import { loadActor, useAgentToken, type AuthPool } from './repository.ts';

type Db = Parameters<typeof loadActor>[0];

export interface IdentityService {
  /** Creates the invited person's account (email and kind come from the invitation) and grants its roles. */
  acceptInvitation(input: unknown, headers: Headers): Promise<{ userId: string; headers: Headers }>;
  /** The actor for a signed-in user, or undefined when archived or unknown. */
  loadActor(userId: string): Promise<Actor | undefined>;
  /**
   * D-33: disconnect an AI agent the person connected — its access and refresh tokens are revoked at once (the
   * OAuth provider checks `revoked` on every use) and the consent is removed, so a new connection asks again.
   */
  revokeAgent(person: Actor, clientId: string): Promise<{ clientId: string }>;
  /**
   * D-61: the person behind a personal agent token (`ocs_pat_…`), or undefined when it is unknown, revoked or
   * expired. Records the use. The audit names the token: "via <channel>:<token name>".
   */
  personOfAgentToken(token: string): Promise<{ userId: string; name: string } | undefined>;
}

export function createIdentityService(deps: {
  kernel: Kernel;
  auth: Auth;
  db: Db;
  authPool: AuthPool;
}): IdentityService {
  const actor = systemActor('identity');
  return {
    async acceptInvitation(input, headers) {
      const parsed = AcceptInvitationRequest.safeParse(input);
      if (!parsed.success) {
        throw new ValidationFailed(
          parsed.error.issues.map((i) => ({ path: i.path.join('.') || '(input)', message: i.message })),
        );
      }
      const req = parsed.data;
      const inv = await deps.kernel.read(invitationByToken, actor, { token: req.token });
      const account =
        inv.roles.length === 0
          ? await resetAccount(deps.auth, inv, req, headers)
          : await createOrResumeAccount(deps.auth, inv, req, headers);
      await deps.kernel.execute(
        acceptInvitation,
        actor,
        { invitationId: inv.id, userId: account.userId },
        'system',
      );
      return account;
    },
    loadActor: (userId) => loadActor(deps.db, userId),
    async revokeAgent(person, clientId) {
      const { adapter } = await deps.auth.$context;
      const mine = [
        { field: 'userId', value: person.id },
        { field: 'clientId', value: clientId },
      ];
      const now = new Date();
      const refreshTokens = await adapter.updateMany({
        model: 'oauthRefreshToken',
        where: mine,
        update: { revoked: now },
      });
      const accessTokens = await adapter.updateMany({
        model: 'oauthAccessToken',
        where: mine,
        update: { revoked: now },
      });
      await adapter.deleteMany({ model: 'oauthConsent', where: mine });
      return deps.kernel.execute(revokeAgent, person, { clientId, accessTokens, refreshTokens }, 'web');
    },
    personOfAgentToken: async (token) =>
      isAgentToken(token) ? useAgentToken(deps.authPool, hashAgentToken(token)) : undefined,
  };
}

interface Invitation {
  readonly email: string;
  readonly kind: 'staff' | 'client' | 'partner';
}
interface AcceptRequest {
  readonly name: string;
  readonly password: string;
}

/**
 * Creates the account inside the invitation scope. If the account already exists, a previous attempt
 * created it and then failed to grant the roles (the invitation is still open, so it was never accepted):
 * the person proves it is theirs with the password and the grant runs again. No other path gets here —
 * an open invitation cannot exist for an email that has a joined account (identity.user.invite refuses it).
 */
async function createOrResumeAccount(
  auth: Auth,
  inv: Invitation,
  req: AcceptRequest,
  headers: Headers,
): Promise<{ userId: string; headers: Headers }> {
  try {
    const signUp = await invitationScope.run({ email: inv.email, kind: inv.kind }, () =>
      auth.api.signUpEmail({
        body: { email: inv.email, name: req.name, password: req.password },
        headers,
        returnHeaders: true,
      }),
    );
    return { userId: signUp.response.user.id, headers: signUp.headers };
  } catch (err) {
    if (!(err instanceof APIError) || err.body?.code !== 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') throw err;
    const signIn = await auth.api.signInEmail({
      body: { email: inv.email, password: req.password },
      headers,
      returnHeaders: true,
    });
    return { userId: signIn.response.user.id, headers: signIn.headers };
  }
}

/**
 * Access reset (identity.user.resetAccess): the account exists, the person proves nothing but holding the one-time
 * link an admin passed on. Sets the new password, removes the TOTP factor (set up again at sign-in, ADR-002) and ends
 * every session, then signs the person in. Name, roles and passkeys stay.
 */
async function resetAccount(
  auth: Auth,
  inv: Invitation,
  req: AcceptRequest,
  headers: Headers,
): Promise<{ userId: string; headers: Headers }> {
  const c = await auth.$context;
  const found = await c.internalAdapter.findUserByEmail(inv.email);
  if (!found) throw new NotFound('user', inv.email);
  const userId = found.user.id;
  await c.internalAdapter.updatePassword(userId, await c.password.hash(req.password));
  await c.adapter.deleteMany({ model: 'twoFactor', where: [{ field: 'userId', value: userId }] });
  await c.internalAdapter.updateUser(userId, { twoFactorEnabled: false });
  await c.internalAdapter.deleteUserSessions(userId);
  const signIn = await auth.api.signInEmail({
    body: { email: inv.email, password: req.password },
    headers,
    returnHeaders: true,
  });
  return { userId: signIn.response.user.id, headers: signIn.headers };
}
