# Pilot host: disk, backup, restore check (7 Dec 2026)

For the host deployment at `valet.vion-cloud.com/ocs` (PM2 + local PostgreSQL 16, no Docker). Scripts:
`infra/pilot/host-backup.sh` and `infra/pilot/host-restore-check.sh` (same logic as the Docker stack's `backup.sh`
and `restore-check.sh`). Go/no-go needs steps 1–4 done. Run as root unless marked. No passwords in this file or in
shell history: the `postgres` OS user reaches the local database over the socket.

## 1. Disk — 98 % full, 1.2 GB free

```sh
df -h /
du -xh --max-depth=2 / 2>/dev/null | sort -h | tail -25     # where the ~29 GB is
docker system df 2>/dev/null                                 # if Docker is installed
journalctl --disk-usage
```

Safe to clear first: `docker image prune -a` (only images no container uses), `journalctl --vacuum-size=500M`,
rotated logs under `/var/log` and `/www/wwwlogs` (`*.gz`, `*.1`). Check old backups of other systems with their owner
before deleting them. Target: at least 10 GB free. Never touch the `ocs` database or `/home/deploy/ocs-*`.

## 2. Daily backup

```sh
install -d -o postgres -g postgres -m 700 /var/backups/ocs
touch /var/log/ocs-backup.log && chown postgres /var/log/ocs-backup.log
cat > /etc/cron.d/ocs-backup <<'CRON'
0 2 * * * postgres BACKUP_DIR=/var/backups/ocs KEEP_DAYS=14 /home/deploy/ocs-app/infra/pilot/host-backup.sh >> /var/log/ocs-backup.log 2>&1
CRON
```

If uploads are stored on disk, add `OCS_FILE_STORE_DIR=<the value in ocs.env>` to that line (the directory must be
readable by `postgres`).

## 3. Off-host copy

One copy outside this server, in the same region as the server (agreed with Legal, Q4). Simplest: an OSS bucket in the
same Alibaba region with `ossutil`; its credentials in `/root/.ossutilconfig`, mode 600:

```sh
echo '30 3 * * * root ossutil sync /var/backups/ocs oss://<bucket>/ocs/ --update >> /var/log/ocs-backup.log 2>&1' \
  > /etc/cron.d/ocs-backup-offsite
```

## 4. Restore check — the go/no-go test

```sh
sudo -u postgres BACKUP_DIR=/var/backups/ocs /home/deploy/ocs-app/infra/pilot/host-backup.sh
sudo -u postgres BACKUP_DIR=/var/backups/ocs /home/deploy/ocs-app/infra/pilot/host-restore-check.sh
```

Expected: `OK` for the checksum, row counts for client, site, action, support_case, commercial_record, audit_event,
and the last line `restore check of ocs-<stamp> passed`. The live database is never touched. Send the full output
and `df -h /` to Vlad.

## 5. Weekly

`tail /var/log/ocs-backup.log`, `ls -lh /var/backups/ocs`, `df -h /`; run step 4 once a week.
