#!/usr/bin/env bash
# Run the producer declaration command shipped with the current staging API.
set -euo pipefail

usage() {
  echo "Usage: STAGING_HOST=<host> $0 --check|--prepare|--dry-run|--apply" >&2
  exit 2
}
[ "$#" = 1 ] || usage
case "$1" in
  --check) exec </dev/null ;;
  --prepare) if [ -t 1 ]; then echo "Redirect the private template to a protected file." >&2; exit 2; fi ;;
  --dry-run|--apply) ;;
  *) usage ;;
esac
exec ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes "deploy@${STAGING_HOST:?Set STAGING_HOST}" \
  "cd /opt/cuentalibre && docker compose exec -T api node dist/verifactu/declare-cli.js --staging $1"
