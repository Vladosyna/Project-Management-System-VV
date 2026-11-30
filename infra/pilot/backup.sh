#!/bin/sh
# OCS pilot backup: the database (pg_dump custom format) and the uploaded files, with a SHA-256 checksum each; keeps
# KEEP_DAYS days. Runs daily in the backup container; also by hand:
#   docker compose run --rm --entrypoint ocs-backup backup
set -eu
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dir=/backups
pg_dump --format=custom --no-owner --file="$dir/ocs-$stamp.dump"
if [ -d /data/files ]; then tar -czf "$dir/ocs-files-$stamp.tar.gz" -C /data/files .; fi
cd "$dir"
sha256sum ocs-*"$stamp".* > "ocs-$stamp.sha256"
find "$dir" -name 'ocs-*' -mtime +"${KEEP_DAYS:-14}" -delete
echo "backup ocs-$stamp done"
