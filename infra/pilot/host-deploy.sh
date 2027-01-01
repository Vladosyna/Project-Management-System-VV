#!/usr/bin/env bash
# OCS pilot host deploy (runbook docs/ocs/runbooks/pilot-host-deploy.md). Run by .github/workflows/deploy-pilot.yml
# over SSH as the deploy user, never by hand on a dirty tree:
#   ssh deploy@host 'bash -s' -- <sha> < infra/pilot/host-deploy.sh
# Expects the web build of that commit at ~/ocs-shared/web-<sha>.tgz (built by CI with OCS_WEB_BASE=/ocs/).
# Steps: code at <sha> → dependencies → migrations → restart API (and worker if running) → swap web files → checks.
# Any failure after the code moved rolls code and web back to the previous release. Migrations are additive
# (ocs-db-migration), so the previous code runs on the migrated schema; they are not reverted.
set -Eeuo pipefail # -E: the ERR trap (rollback) also fires inside functions

sha=${1:?usage: host-deploy.sh <commit sha>}
app=/home/deploy/ocs-app
shared=/home/deploy/ocs-shared
webroot=/opt/vion/ocs/webroot
# The address the API itself is set to, so that a new host name is changed in one place (ocs.env).
public=$( (. "$shared/ocs.env" && printf '%s' "${OCS_PUBLIC_URL:-}") 2>/dev/null || true)
public=${public:-https://valet.vion-cloud.com/ocs}
public=${public%/}
bundle=$shared/web-$sha.tgz
log() { printf '[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
# A non-interactive SSH session has no pnpm on PATH on the pilot host (7 Dec); corepack runs the version pinned
# in package.json (packageManager), as long as it is called from the repository.
if ! command -v pnpm >/dev/null 2>&1; then pnpm() { corepack pnpm "$@"; }; fi
command -v pm2 >/dev/null 2>&1 || { log "pm2 not on PATH"; exit 1; }

[ -f "$bundle" ] || { log "missing $bundle"; exit 1; }
# On a full disk the upload leaves a file of the right size with nothing in it (14 Dec).
gzip -t "$bundle" 2>/dev/null || { log "bundle is damaged (disk full during the upload?): $(df -h / | tail -n 1)"; exit 1; }
cd "$app"
# Tools first, before anything moves: a missing tool must stop the deploy, not trigger a rollback.
pnpm -v >/dev/null || { log "pnpm not available"; exit 1; }
prev=$(git rev-parse HEAD)
log "from ${prev:0:7} to ${sha:0:7}"

# A dirty tree means someone edited the server by hand: keep their change as a patch, then deploy from git.
if [ -n "$(git status --porcelain --untracked-files=normal)" ]; then
  keep=$shared/local-changes-$(date -u +%Y%m%dT%H%M%SZ).patch
  git add -N . && git diff > "$keep"
  log "local changes saved to $keep"
fi

with_env() { (set -a; . "$shared/ocs.env"; set +a; cd "$app"; "$@"); }

checkout() {
  git fetch -q origin main
  git reset -q --hard "$1"
  git clean -qfd -e node_modules
  pnpm install --frozen-lockfile --reporter=silent
}

restart() {
  pm2 restart ocs-api --update-env >/dev/null
  if pm2 describe ocs-worker >/dev/null 2>&1; then pm2 restart ocs-worker --update-env >/dev/null; fi
}

swap_web() { # $1: directory with the new files
  rm -rf "$webroot/ocs.prev"
  if [ -d "$webroot/ocs" ]; then mv "$webroot/ocs" "$webroot/ocs.prev"; fi
  mv "$1" "$webroot/ocs"
}

check() {
  local ok=1 i health
  for i in $(seq 1 20); do
    # /api/health also asks the database. 401: a release from before it (the session gate), reached only by a rollback.
    health=$(curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:3020/api/health) || true
    [ "$health" = 200 ] && ok=0 && break
    if [ "$health" = 401 ]; then curl -fsS http://127.0.0.1:3020/api/auth/ok >/dev/null 2>&1 && ok=0 && break; fi
    sleep 1
  done
  [ $ok -eq 0 ] || { log "API or database not healthy (last answer $health)"; return 1; }
  # Read the page first: `curl | grep -q` under pipefail fails when grep exits early.
  local page
  page=$(curl -fsS "$public/") || { log "sign-in page not served"; return 1; }
  [[ $page == *'<title>OCS</title>'* ]] || { log "sign-in page is not OCS"; return 1; }
  # The auth client must reach the API under the sub-path (7 Dec: it hit the host root, 405).
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -d '{}' \
    "$public/api/auth/two-factor/enable")
  case "$code" in 400 | 401 | 403) ;; *) log "auth endpoint answered $code"; return 1 ;; esac
  # AI clients (MCP) must be sent to the sub-path, not the host root (7 Dec: they got the root's HTML).
  local meta
  meta=$(curl -fsS "$public/.well-known/oauth-protected-resource") || { log "MCP discovery not served"; return 1; }
  [[ $meta == *"\"resource\":\"$public/mcp\""* ]] || { log "MCP discovery points elsewhere: $meta"; return 1; }
  local js
  js=$(grep -o 'assets/index-[^"]*\.js' "$webroot/ocs/index.html" | head -n 1)
  curl -fsS -o /dev/null "$public/$js" || { log "web assets not served"; return 1; }
}

rollback() {
  trap - ERR # a failing step below must not start another rollback
  log "FAILED — rolling back to ${prev:0:7}"
  set +e
  checkout "$prev"
  restart
  if [ -d "$webroot/ocs.prev" ]; then
    rm -rf "$webroot/ocs.failed" && mv "$webroot/ocs" "$webroot/ocs.failed" && mv "$webroot/ocs.prev" "$webroot/ocs"
  fi
  check && log "rolled back, healthy" || log "rolled back, STILL UNHEALTHY — needs a person"
  exit 1
}

staging=$webroot/ocs.new
rm -rf "$staging" && mkdir -p "$staging"
tar -xzf "$bundle" -C "$staging"
[ -f "$staging/index.html" ] || { log "bundle has no index.html"; exit 1; }
# Display font (design system): the files stay on the host, the licence allows use, not redistribution, so they are
# never in the repo or the bundle. Hard links, not a symlink: the web server cannot enter /home/deploy. No folder, no fonts:
# the page falls back to Arial / YaHei.
if [ -f "$shared/fonts/fonts.css" ]; then
  mkdir -p "$staging/fonts"
  for f in "$shared"/fonts/fonts.css "$shared"/fonts/*.woff2; do
    cp -l "$f" "$staging/fonts/" 2>/dev/null || cp "$f" "$staging/fonts/"
  done
  chmod 644 "$staging"/fonts/*
fi

# A page opened before this deploy still asks for the files of its own build (pictures of the guide, screens loaded on
# demand). Their names carry a hash, so they never clash: the ones built in the last 14 days stay beside the new ones.
if [ -d "$webroot/ocs/assets" ]; then
  mkdir -p "$staging/assets"
  while IFS= read -r -d '' f; do
    to=$staging/assets/${f##*/}
    [ -e "$to" ] || cp -pl "$f" "$to" 2>/dev/null || cp -p "$f" "$to"
  done < <(find "$webroot/ocs/assets" -maxdepth 1 -type f -mtime -14 -print0)
fi

trap rollback ERR
checkout "$sha"
with_env node --import tsx apps/api/src/migrate.ts
restart
swap_web "$staging"
check
trap - ERR

rm -f "$bundle"
find "$shared" -maxdepth 1 -name 'web-*.tgz' -mtime +2 -delete
rm -rf "$webroot/ocs.failed"
log "deployed ${sha:0:7}: healthy"
