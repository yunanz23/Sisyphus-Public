#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p backups
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dest="backups/study-${stamp}.tar.gz"
tmp=$(mktemp "backups/.study-${stamp}.XXXXXX")
trap 'rm -f "$tmp"; docker compose start app >/dev/null' EXIT
docker compose stop app >/dev/null
docker compose run --no-deps --rm -T --entrypoint tar app -C /data -czf - . > "$tmp"
tar -tzf "$tmp" | awk '/^\.\/study\.sqlite$/ { db=1 } END { exit !db }'
mv -n "$tmp" "$dest"
sha256sum "$dest" > "$dest.sha256"
printf '%s\n' "$dest"
