#!/usr/bin/env bash
# Writes a server's settings from its GitHub environment (`staging` or `production`), so
# nobody edits them on the server: `.env` with the names `deploy/cloud/.env.example` lists, and
# `backup.env` with those in `deploy/cloud/backup.env.example` (only when BACKUP_BUCKET is set).
# Takes GitHub variables as JSON in SETTINGS and individual secrets as DEPLOY_SECRET_<name>.
# The third argument is the image the server runs.
#
#   deploy/cloud/server-env.sh <environment> <output directory> <image>
set -euo pipefail

usage='usage: server-env.sh <staging|production> <output directory> <image>'
environment=${1:?$usage}
out=${2:?$usage}
image=${3:?$usage}
case $environment in staging | production) ;; *) echo "$usage" >&2; exit 1 ;; esac
here=$(dirname "$0")
all=$(jq -n '
  ((env.SETTINGS | select(. != "") // "{}") | fromjson) +
  (env | with_entries(
    select((.key | startswith("DEPLOY_SECRET_")) and .value != "")
    | .key |= ltrimstr("DEPLOY_SECRET_")
  ))
')

# The names an example file lists, set or commented out, with the values the environment has for them
pick() {
  local names
  names=$(sed -nE 's/^#? ?([A-Z][A-Z0-9_]*)=.*/\1/p' "$1" | grep -vx API_IMAGE | jq -R . | jq -s .)
  jq --argjson names "$names" 'with_entries(select(.key as $name | $names | index($name)) | select(.value != ""))' <<<"$all"
}
settings=$(pick "$here/.env.example")
backup=$(pick "$here/backup.env.example")

get() { jq -r --arg name "$1" '.[$name] // empty' <<<"$settings"; }
fail() { echo "server-env: $*" >&2; exit 1; }

for name in API_DOMAIN TUNNEL_TOKEN WEB_ORIGIN POSTGRES_PASSWORD BETTER_AUTH_SECRET; do
  [ -n "$(get "$name")" ] || fail "$name is missing from the $environment environment"
done
if [ "$environment" = staging ]; then
  # Nothing real leaves staging: no live charges, and no email to anyone but the owner
  case $(get STRIPE_SECRET_KEY) in sk_live_* | rk_live_*) fail "STRIPE_SECRET_KEY is a live key" ;; esac
  [ -z "$(get SMTP_URL)" ] || [ -n "$(get EMAIL_REDIRECT_TO)" ] || fail "SMTP_URL needs EMAIL_REDIRECT_TO in staging"
  # The API talks to the AEAT's real endpoint unless told otherwise
  [ "$(get VERIFACTU_ENV)" = test ] || fail "VERIFACTU_ENV must be test in staging"
else
  # Real customers would sign up and never be charged
  case $(get STRIPE_SECRET_KEY) in sk_test_* | rk_test_*) fail "STRIPE_SECRET_KEY is a test key" ;; esac
  # Users' email would all go to one address
  [ -z "$(get EMAIL_REDIRECT_TO)" ] || fail "EMAIL_REDIRECT_TO is for staging only"
fi

get_backup() { jq -r --arg name "$1" '.[$name] // empty' <<<"$backup"; }
if jq -e 'keys | any(startswith("BACKUP_FILES_"))' <<<"$backup" >/dev/null; then
  for name in BACKUP_BUCKET BACKUP_ENDPOINT BACKUP_REGION BACKUP_ACCESS_KEY_ID BACKUP_SECRET_ACCESS_KEY \
    BACKUP_FILES_BUCKET BACKUP_FILES_ENDPOINT BACKUP_FILES_REGION BACKUP_FILES_ACCESS_KEY_ID BACKUP_FILES_SECRET_ACCESS_KEY; do
    [ -n "$(get_backup "$name")" ] || fail "$name is required for files backups"
  done
  [ "$(get_backup BACKUP_FILES_BUCKET)" != "$(get_backup BACKUP_BUCKET)" ] ||
    fail "files backups need different source and destination buckets"
  [ "$(get_backup BACKUP_FILES_ACCESS_KEY_ID)" != "$(get_backup BACKUP_ACCESS_KEY_ID)" ] &&
    [ "$(get_backup BACKUP_FILES_ACCESS_KEY_ID)" != "$(get S3_ACCESS_KEY_ID)" ] ||
    fail "files backups need a separate read-only key"
fi

# Compose and sh read single-quoted values as they are, with no way to escape a quote
jq -e -s 'add | all(.[]; (contains("'"'"'") or contains("\n")) | not)' <<<"$settings $backup" >/dev/null ||
  fail "a value holds a single quote or a line break"

lines() { jq -r 'to_entries[] | "\(.key)='"'"'\(.value)'"'"'"'; }
umask 077
mkdir -p "$out"
{
  lines <<<"$settings"
  echo "API_IMAGE='$image'"
} >"$out/.env"
if [ "$(jq -r '.BACKUP_BUCKET // empty' <<<"$backup")" ]; then
  lines <<<"$backup" >"$out/backup.env"
fi
