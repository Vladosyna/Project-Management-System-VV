#!/bin/sh
# OCS backup on a host without Docker (runbook docs/ocs/runbooks/pilot-host-backup.md): the same dump and checksums as
# backup.sh, into BACKUP_DIR, plus the uploaded files if OCS_FILE_STORE_DIR is set. Run as the postgres OS user.
set -eu
dir=${BACKUP_DIR:?set BACKUP_DIR}
export PGDATABASE="${PGDATABASE:-ocs}"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
pg_dump --format=custom --no-owner --file="$dir/ocs-$stamp.dump"
if [ -n "${OCS_FILE_STORE_DIR:-}" ] && [ -d "$OCS_FILE_STORE_DIR" ]; then
  tar -czf "$dir/ocs-files-$stamp.tar.gz" -C "$OCS_FILE_STORE_DIR" .
fi
cd "$dir"
sha256sum ocs-*"$stamp".* > "ocs-$stamp.sha256"
find "$dir" -name 'ocs-*' -mtime +"${KEEP_DAYS:-14}" -delete
echo "backup ocs-$stamp done"
