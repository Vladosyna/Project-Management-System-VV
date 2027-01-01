# Pilot host: automatic deploy (7 Dec 2026)

Every commit on `main` that passes CI is deployed to `https://valet.vion-cloud.com/ocs/` by
`.github/workflows/deploy-pilot.yml` (Vlad, 7 Dec). Nobody edits code on the server: a change goes through a PR.

## What happens

1. GitHub builds the web app for the `/ocs` sub-path (`OCS_WEB_BASE=/ocs/`) and copies it to the host.
2. `infra/pilot/host-deploy.sh` on the host, as `deploy`:
   - saves any hand edits on the server as `~/ocs-shared/local-changes-<time>.patch`, then sets
     `~/ocs-app` to the commit (`git reset --hard`) and runs `pnpm install --frozen-lockfile`;
   - runs the migrations, restarts `ocs-api` (and `ocs-worker` if it runs);
   - adds the display font: if `~/ocs-shared/fonts/fonts.css` exists, it and the `.woff2` files go into the new web
     files as `/ocs/fonts/` (hard links). The font files stay on the host only: the Alibaba PuHuiTi licence allows use,
     not redistribution, so they never go into the repo. Without the folder the page uses Arial / YaHei;
   - swaps `/opt/vion/ocs/webroot/ocs` (the previous one stays as `ocs.prev`); files in `assets/` built in the last 14 days are kept, so a page opened before the deploy still finds its own;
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
- Status: `pm2 status`, `curl -s http://127.0.0.1:3020/api/health` (503: the database does not answer).

## Disk full

The deploy stops before the upload when the host has less than 2 GB free. A failed deploy is not retried: free the
space, then run it by hand (above) or merge the next change.

On 14 Dec 2026 the disk was full: PostgreSQL refused connections, sign-in answered 500 and three deploys failed. The
space was taken by MySQL binary logs (25 GB, kept 30 days by default), which belong to another application on the host.
They are now kept 3 days (`binlog_expire_logs_seconds = 259200`, persisted in MySQL). To look again, as root:
`du -xh --max-depth=3 / | sort -rh | head -40`. Never delete files under `/var/lib/mysql` or `/var/lib/postgresql` by
hand.

## Sign-in rate limits (audit H1, 14 Dec)

Sign-in and 2FA codes are limited to 10 tries a minute per client address, whatever `NODE_ENV` is. The API reads the
client address from a header the reverse proxy sets:

1. nginx, in the `location` that proxies to the API: `proxy_set_header X-Real-IP $remote_addr;` (replaces any value a
   client sends). `sudo nginx -t && sudo systemctl reload nginx`.
2. `~/ocs-shared/ocs.env`: `OCS_CLIENT_IP_HEADER=X-Real-IP`, then `pm2 restart ocs-api --update-env`.

Without step 2 every client shares one limit per path: guessing is still stopped, but one guesser can block sign-in
for everyone for a minute. Without step 1 a client could choose its own address and dodge the limit.

## Files from the market: virus scan (MI-5, 03-engineering-rules §7)

The market's page takes photos and files only when the API has file storage **and** a virus scanner; without them it says
to send files by e-mail. Do this once, as root, before market access is switched on:

1. Free memory: ClamAV keeps its signatures in memory, about 1.5 GB (`free -h` first).
2. Install ClamAV with its daemon and updater from the system's packages (Debian / Ubuntu: `apt install clamav-daemon
   clamav-freshclam`; Alibaba Cloud Linux / RHEL family: `clamd` and `clamav-update` from EPEL).
3. In the daemon's `clamd.conf`: `TCPSocket 3310`, `TCPAddr 127.0.0.1` (never a public address), `StreamMaxLength 30M`.
   Start the daemon and the updater and enable both at boot.
4. nginx: `client_max_body_size 30m;` for the `/ocs/api/` location, else larger photos are refused (default 1 MB).
5. `~/ocs-shared/ocs.env`: `OCS_CLAMAV_HOST=127.0.0.1` (`OCS_CLAMAV_PORT` only if not 3310) and `OCS_FILE_STORE_DIR` or
   `OCS_S3_*`, then `pm2 restart ocs-api --update-env`.

   The files of letters (D-95) use the same two settings with `OCS_FILE_STORE_DIR`: also `pm2 restart ocs-worker --update-env`.

If the scanner stops, uploads fail and nothing unscanned is kept.

## Before people outside Vionvision get in (market, installers)

Each group has its own switch in `packages/core/permissions/checker.ts`: `MARKET_ACCESS_ENABLED`, `PARTNER_ACCESS_ENABLED`,
`CLIENT_ACCESS_ENABLED`. A switch is turned on in an `arch/` PR with a decisions-log entry, after a person's security
review of that scope (03-engineering-rules §7); for the market the audit of 1 Jan 2027 counts (D-102). On the host first:

1. The client address (sign-in rate limits, above) and the virus scan with file storage (above).
2. nginx, in the `location` of the pages (`/ocs/`), where the API's own headers do not reach:

   ```nginx
   add_header X-Frame-Options DENY always;
   add_header X-Content-Type-Options nosniff always;
   add_header Referrer-Policy no-referrer always;
   ```

   A `location` with its own `add_header` no longer takes those of the `server` block: repeat any it needs. Then
   `sudo nginx -t && sudo systemctl reload nginx`, and look: `curl -sI https://<host>/ocs/`.

   `Strict-Transport-Security` is not in the list: the API already sends it, and it holds for the whole host name. A
   browser that has used OCS therefore opens nothing on this host over plain HTTP, on any port.
3. `OCS_SMTP_*` in `~/ocs-shared/ocs.env`: the one-time codes go by e-mail. Try it with a code to your own address.
4. **Admin → Users**: end the access of test accounts.

## A host name of its own

OCS gets its own name before outside people sign in: a browser keeps sign-ins and storage per host name, so no other
application shares one with OCS. `infra/pilot/nginx-ocs.conf` is the whole site: pages, API, the headers above, the
client address and the 30 MB limit. Write the new name for `<name>`.

1. DNS: an A record `<name>` → the host. Wait until `dig +short <name>` answers with its address.
2. Certificate, as root: `certbot certonly --nginx -d <name>` (or the way the other names of this host get theirs; then
   change the two `ssl_certificate` paths).
3. Copy the file to the host as `ocs.conf` beside the other sites, replace `OCS_HOST` in it, `sudo nginx -t && sudo
   systemctl reload nginx`. `curl -sI https://<name>/ocs/` shows 200 and the three headers. People still work on the
   old address at this point.
4. `~/ocs-shared/ocs.env`: `OCS_PUBLIC_URL=https://<name>/ocs` and `OCS_CLIENT_IP_HEADER=X-Real-IP`, then
   `pm2 restart ocs-api ocs-worker --update-env`. From here sign-in works on the new name only. The deploy script reads
   the same setting.
5. Old address, in its nginx site: pages go to the new name, calls of other systems still arrive.

   ```nginx
   location /ocs/ { return 302 https://<name>$request_uri; }
   ```

   Keep a `location /ocs/api/hooks/` with the old `proxy_pass` lines until DHL has the new address.
6. Check: sign in, open a store, upload a file, Actions → deploy-pilot → Run workflow (green).

People sign in again once: password and the six-digit code stay the same. A passkey belongs to a host name: sign in with the
code and add it again. AI clients are connected again with `https://<name>/ocs/mcp`.

To go back: the old `OCS_PUBLIC_URL`, restart, and take the redirect out.

## Room on the disk: copies of files that are in DingTalk (D-97)

Off by default: every copy stays. Switch it on only after the DingTalk app may read files (Q5) and
`apps/worker/src/smoke/dingtalk.ts` printed `result: same`. In `~/ocs-shared/ocs.env`: `OCS_FILE_COPY_DAYS=90` (days without use),
next to the `OCS_DT_*` settings and `OCS_FILE_STORE_DIR`, then `pm2 restart ocs-worker ocs-api --update-env`. The worker logs one line an hour,
`"job":"file-copies"`, with how many copies were due, removed and kept. To switch it off, empty the setting; removed copies
still come back when someone opens the file, so the `OCS_DT_*` settings must stay. The nightly backup holds only the copies on the
server at that time; the files themselves are then in DingTalk.
