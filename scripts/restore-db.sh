#!/usr/bin/env sh
set -eu

if [ "$#" -ne 2 ] || [ "$1" != "--yes" ] || [ -z "${DATABASE_URL:-}" ]; then
  echo "Usage: DATABASE_URL=... $0 --yes <backup.dump|backup.dump.gpg|backup.dump.age>" >&2
  exit 1
fi

target="$2"
echo "Target database: $DATABASE_URL" >&2

case "$target" in
  *.gpg)
    [ -n "${BACKUP_ENCRYPT_RECIPIENT:-}" ] || true
    decrypted="${target%.gpg}"
    gpg --decrypt --output "$decrypted" "$target"
    target="$decrypted"
    ;;
  *.age)
    decrypted="${target%.age}"
    age --decrypt --output "$decrypted" "$target"
    target="$decrypted"
    ;;
esac

pg_restore --clean --if-exists --no-owner --no-acl --dbname="$DATABASE_URL" "$target"
