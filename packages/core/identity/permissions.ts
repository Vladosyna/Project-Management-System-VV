// Identity permissions (F0.8). Protected module: changes need the architect role.
import { permission } from '../kernel/index.ts';

export const identityPermissions = {
  inviteUser: permission('identity.user.invite', {
    description: 'Invite a new staff user by link',
    roles: ['admin', 'director'],
  }),
  invitePartnerUser: permission('identity.partnerUser.invite', {
    description:
      'Invite a person of an installer company to its own account by link (PC AC1, D-83); no link is issued while external access is closed. A person only.',
    roles: ['admin', 'director'],
  }),
  readUsers: permission('identity.user.read', {
    description: 'See the user list with roles and MFA status',
    roles: ['admin', 'director'],
  }),
  assignRoles: permission('identity.user.assignRoles', {
    description: 'Grant or remove roles of a staff user; a removed role is revoked, never deleted',
    roles: ['admin'],
  }),
  resetAccess: permission('identity.user.resetAccess', {
    description:
      'Issue a one-time link with which a staff user or a person of an installer (D-83) sets a new password; their MFA and sessions are reset (Vlad, 8 Dec)',
    roles: ['admin'],
  }),
  archiveUser: permission('identity.user.archive', {
    description: 'Archive (deactivate) a user — never delete',
    roles: ['admin'],
  }),
  acceptInvitation: permission('identity.invitation.accept', {
    description: 'Grant the invited roles once the invited person has set a password (system only)',
    roles: ['system'],
  }),
  readInvitationByToken: permission('identity.invitation.readByToken', {
    description: 'Look up an open invitation by its link token (system only)',
    roles: ['system'],
  }),
  bootstrapAdmin: permission('identity.invitation.bootstrapAdmin', {
    description: 'Invite the first admin while no user exists (system only, installation)',
    roles: ['system'],
  }),
  readSelf: permission('identity.self.read', {
    description: 'See own profile, roles and sessions',
    roles: [
      'director',
      'pm',
      'sales',
      'rnd',
      'finance',
      'management',
      'sponsor',
      'admin',
      'client',
      'partner',
    ],
  }),
  revokeAgent: permission('identity.agent.revoke', {
    description:
      'Disconnect an AI agent the person connected to OCS: revoke its tokens and the consent at once (D-33)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  endAccess: permission('identity.user.endAccess', {
    description:
      'End the access of a person at once, with a reason: sign-in, open sessions, AI agents and tokens. The account and its roles stay on record; never oneself, never the last admin (ADR-002 §5).',
    roles: ['admin'],
  }),
  restoreAccess: permission('identity.user.restoreAccess', {
    description:
      'Give a person whose access ended the same account and roles back, with a reason (ADR-002 §5).',
    roles: ['admin'],
  }),
  setupAgentResource: permission('identity.agentResource.setup', {
    description:
      'Create the MCP resource client OCS uses to check AI agent tokens (introspection); its secret is shown once (D-33)',
    roles: ['admin'],
  }),
  createAgentToken: permission('identity.agentToken.create', {
    description:
      'Create a personal token for an AI agent that cannot sign in with OAuth; shown once, at most 90 days (D-61)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  readAgentTokens: permission('identity.agentToken.read', {
    description: 'See own personal agent tokens: name, hint, expiry, last use — never the token (D-61)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  revokeAgentToken: permission('identity.agentToken.revoke', {
    description: 'Revoke one of own personal agent tokens at once (D-61)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
};
