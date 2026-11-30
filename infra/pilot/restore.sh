#!/bin/sh
# OCS pilot restore (disaster recovery). Replaces the live database with a backup. Stop the API and the worker first:
#   docker compose stop api worker && docker compose run --rm --entrypoint ocs-restore backup /backups/<file.dump> && docker compose up -d
# Asks for confirmation; never run it to "test" — use ocs-restore-check for that.
set -eu
dump=${1:?usage: ocs-restore <file.dump>}
name=$(basename "$dump" .dump)
(cd /backups && grep " $name.dump\$" "$name.sha256" | sha256sum -c -)
printf 'This replaces the live database "%s" with %s. Type the database name to continue: ' "$PGDATABASE" "$name"
read -r answer
[ "$answer" = "$PGDATABASE" ] || { echo 'cancelled'; exit 1; }
# Recreate the database and restore into it empty: no half-cleaned objects, no ignored errors.
dropdb --force --maintenance-db=postgres "$PGDATABASE"
createdb --maintenance-db=postgres "$PGDATABASE"
pg_restore --exit-on-error --no-owner --dbname="$PGDATABASE" "$dump"
echo "restored $name"
