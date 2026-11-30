#!/bin/sh
# OCS pilot restore check (go/no-go: "restore from backup tested"). Restores the newest backup, or the file given, into
# a throw-away database next to the live one, checks the checksum and that the key tables answer, then drops it.
# The live database is never touched. Usage: docker compose run --rm --entrypoint ocs-restore-check backup [/backups/file.dump]
set -eu
dir=/backups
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
