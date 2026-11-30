# Runbook — OCS pilot deployment (go/no-go 7 Dec)

One Linux server with Docker runs the whole pilot: PostgreSQL, the API, the worker, HTTPS (Caddy) and a daily backup. The same files work on Aliyun, another cloud or a local provider (Vlad, 29 Nov). Files: `infra/pilot/`. Data residency: put the server in the region agreed for the pilot clients (D-48).

## 1. Server

- Linux, 2 vCPU, 4 GB RAM, 40 GB disk minimum; Docker Engine with the compose plugin.
- A DNS name (e.g. `ocs.<company domain>`) pointing at the server; ports 80 and 443 open. Caddy gets the certificate itself.
- No other service on ports 80/443.

## 2. First install

```sh
git clone <repository> ocs && cd ocs
docker build -f infra/pilot/Dockerfile -t ocs:pilot .
cp infra/pilot/.env.example infra/pilot/.env   # fill in; never commit it
cd infra/pilot && docker compose up -d
docker compose ps                                # db healthy; migrate exited 0; api, worker, web, backup running
```

- `.env`: set `OCS_DOMAIN`, `OCS_PUBLIC_URL=https://<domain>`, and long random `POSTGRES_PASSWORD` and `OCS_AUTH_SECRET` (`openssl rand -base64 48`). Integrations (device platform, DingTalk, DHL, S3) stay empty until their access exists; the worker then skips those jobs.
- Behind a company proxy that re-signs TLS, add its CA to the build only: `docker build --secret id=ca,src=<ca.pem> …`. It never enters the image.

## 3. First admin

```sh
docker compose run --rm api node --import tsx apps/api/src/bootstrap-admin.ts <admin e-mail>
```

Prints a one-time link (valid 7 days). Open it, set the password, set up the authenticator app. The admin then invites everyone else from **Admin**. Never send the link through a client channel.

## 4. Update to a new version

```sh
git pull && docker build -f infra/pilot/Dockerfile -t ocs:pilot .
docker compose run --rm --entrypoint ocs-backup backup   # a backup before every update
docker compose up -d                                      # migrate runs first, then api and worker restart
```

## 5. Backups

- **Daily at 02:00** server time the `backup` service writes `/backups/ocs-<UTC time>.dump` (database), `ocs-files-<time>.tar.gz` (uploaded files) and `ocs-<time>.sha256`; it keeps 14 days (`BACKUP_KEEP_DAYS`).
- **Off the server:** copy the backups volume to storage in the same region every day (provider snapshot, object storage, or `docker run --rm -v ocs_backups:/b alpine tar -C /b -c . | …`). A backup only on the same disk is not a backup.
- By hand: `docker compose run --rm --entrypoint ocs-backup backup`.

## 6. Restore check (go/no-go: "restore from backup tested")

```sh
docker compose run --rm --entrypoint ocs-restore-check backup               # newest backup
docker compose run --rm --entrypoint ocs-restore-check backup /backups/<file>.dump
```

Verifies the checksum, restores into a throw-away database next to the live one, counts the key tables, drops it. The live database is never touched. Run it weekly and before go-live; note the result in the pilot log.

## 7. Disaster recovery

```sh
docker compose stop api worker
docker compose run --rm -T --entrypoint ocs-restore backup /backups/<file>.dump   # asks you to type the database name
docker compose up -d
```

Recreates the database and restores into it; then the API and the worker start again. Files: unpack the matching `ocs-files-<time>.tar.gz` into the `files` volume.

## 8. Checks after any change

- `https://<domain>/` shows the sign-in page; `https://<domain>/api/me` answers 401 when signed out; HTTP redirects to HTTPS.
- `docker compose logs worker` shows no restart loop.
- Sign in with the admin and open **Cases** and **Weekly report**.

## Verified (30 Nov, local run of these files)

Image build; `docker compose up` (migrate, api, worker, web, backup); HTTPS, security headers, HTTP→HTTPS; first admin through the browser (invitation, password, authenticator, Cases, Weekly report); daily backup by hand with checksums; restore check (3 clients, 12 sites, 27 audit events); disaster recovery after a simulated loss (12 sites back, no restore errors). Found and fixed on the way: hourly worker jobs were refused by the scheduler, so the worker could not start.

## Not yet (follow-ups)

- A separate database login for the app without ownership rights (today the app logs in as the owner; RLS still applies through `SET LOCAL ROLE ocs_app`).
- Off-server backup copy automated per provider.
- Monitoring and alerting on the server (disk, container restarts, certificate expiry).
