#!/usr/bin/env sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi

retention_days="${BACKUP_RETENTION_DAYS:-30}"
encrypt_method="${BACKUP_ENCRYPT_METHOD:-none}"
recipient="${BACKUP_ENCRYPT_RECIPIENT:-}"
age_recipient="${AGE_RECIPIENT:-}"

mkdir -p backups
umask 077
file="backups/vibe-pk-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > "$file"

case "$encrypt_method" in
  none)
    ;;
  gpg)
    [ -n "$recipient" ] || { echo "BACKUP_ENCRYPT_RECIPIENT is required for gpg" >&2; exit 1; }
    gpg --batch --yes --encrypt --recipient "$recipient" --output "${file}.gpg" "$file"
    rm -f "$file"
    file="${file}.gpg"
    ;;
  age)
    [ -n "$age_recipient" ] || { echo "AGE_RECIPIENT is required for age" >&2; exit 1; }
    age --encrypt --recipient "$age_recipient" --output "${file}.age" "$file"
    rm -f "$file"
    file="${file}.age"
    ;;
  *)
    echo "Unsupported BACKUP_ENCRYPT_METHOD: $encrypt_method" >&2
    exit 1
    ;;
esac

chmod 600 "$file"
find backups -type f -mtime "+$retention_days" -delete
echo "$file"
