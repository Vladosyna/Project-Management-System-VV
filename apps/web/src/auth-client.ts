// better-auth browser client: same origin (/api/auth via the dev proxy or the reverse proxy in production).
import { createAuthClient } from 'better-auth/react';
import { twoFactorClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { withBase } from './base-path.ts';

export const authClient = createAuthClient({
  // Under a sub-path (/ocs) the client calls origin + basePath as an absolute URL, which the fetch wrapper does
  // not rewrite; the prefix goes here, or sign-in, 2FA and passkeys hit the host's root.
  basePath: withBase('/api/auth'),
  // oauthProviderClient: carries the signed OAuth query through sign-in and consent when an AI client sent the
  // person here (D-33).
  plugins: [twoFactorClient(), passkeyClient(), oauthProviderClient()],
});
