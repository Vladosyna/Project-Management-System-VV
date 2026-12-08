#!/bin/sh
# OCS restore check on a host without Docker (go/no-go: "restore from backup tested"): restores the newest backup in
# BACKUP_DIR, or the file given, into a throw-away database, checks the checksum and the key tables, then drops it.
# The live database is never touched. Run as the postgres OS user.
set -eu
dir=${BACKUP_DIR:?set BACKUP_DIR}
dump=${1:-$(ls -1t "$dir"/ocs-*.dump | head -n 1)}
name=$(basename "$dump" .dump)
(cd "$dir" && grep " $name.dump\$" "$name.sha256" | sha256sum -c -)
check=ocs_restore_check
dropdb --if-exists "$check"
createdb "$check"
pg_restore --exit-on-error --no-owner --dbname="$check" "$dump"
for table in client site action support_case commercial_record audit_event; do
  printf '%s: ' "$table"
  psql --dbname="$check" -tAc "SELECT count(*) FROM $table"
done
dropdb "$check"
echo "restore check of $name passed"
