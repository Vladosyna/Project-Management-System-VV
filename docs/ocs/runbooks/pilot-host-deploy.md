# Pilot host: automatic deploy (7 Dec 2026)

Every commit on `main` that passes CI is deployed to `https://valet.vion-cloud.com/ocs/` by
`.github/workflows/deploy-pilot.yml` (Vlad, 7 Dec). Nobody edits code on the server: a change goes through a PR.

## What happens

1. GitHub builds the web app for the `/ocs` sub-path (`OCS_WEB_BASE=/ocs/`) and copies it to the host.
2. `infra/pilot/host-deploy.sh` on the host, as `deploy`:
   - saves any hand edits on the server as `~/ocs-shared/local-changes-<time>.patch`, then sets
     `~/ocs-app` to the commit (`git reset --hard`) and runs `pnpm install --frozen-lockfile`;
   - runs the migrations, restarts `ocs-api` (and `ocs-worker` if it runs);
   - swaps `/opt/vion/ocs/webroot/ocs` (the previous one stays as `ocs.prev`);
   - checks: API healthy, sign-in page served, `/ocs/api/auth/two-factor/enable` reaches the API, assets served.
3. If anything fails after the code moved, code and web files go back to the previous release and the run is red.
   Migrations are additive, so they are not reverted.

## Settings (GitHub → Settings → Secrets and variables → Actions)

| Name | Kind | Value |
|---|---|---|
| `PILOT_HOST` | variable | the host's IP |
| `PILOT_USER` | variable | `deploy` |
| `PILOT_SSH_KEY` | secret | private key of the deploy user |
| `PILOT_KNOWN_HOSTS` | secret | `ssh-keyscan -t ed25519 <host>` output, checked once by a person |

Secrets in `~/ocs-shared/ocs.env` on the host stay there; the workflow never reads them.

## By hand

- Deploy main again: Actions → deploy-pilot → Run workflow (branch `main`).
- Roll back: revert the commit on `main` (a PR); the revert deploys like any change.
- Status: `pm2 status`, `curl -s http://127.0.0.1:3020/api/auth/ok`.

## Sign-in rate limits (audit H1, 14 Dec)

Sign-in and 2FA codes are limited to 10 tries a minute per client address, whatever `NODE_ENV` is. The API reads the
client address from a header the reverse proxy sets:

1. nginx, in the `location` that proxies to the API: `proxy_set_header X-Real-IP $remote_addr;` (replaces any value a
   client sends). `sudo nginx -t && sudo systemctl reload nginx`.
2. `~/ocs-shared/ocs.env`: `OCS_CLIENT_IP_HEADER=X-Real-IP`, then `pm2 restart ocs-api --update-env`.

Without step 2 every client shares one limit per path: guessing is still stopped, but one guesser can block sign-in
for everyone for a minute. Without step 1 a client could choose its own address and dodge the limit.
