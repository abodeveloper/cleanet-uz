#!/bin/bash
# ─────────────────────────────────────────────────────────────
# Kunlik zaxira nusxa: baza + yuklangan fayllar.
# Cron'ga qo'yish (serverda, root sifatida):
#   crontab -e
#   0 2 * * * /opt/eco-wash-erp/deploy/backup.sh >> /var/log/smartwash-backup.log 2>&1
# ─────────────────────────────────────────────────────────────
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/smartwash}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"

# shellcheck disable=SC1091
set -a; source "$DEPLOY_DIR/.env"; set +a

mkdir -p "$BACKUP_DIR"
cd "$DEPLOY_DIR"

echo "[$(date)] Baza zaxirasi boshlandi"
docker compose exec -T postgres \
  pg_dump -U "$DB_USERNAME" -d "$DB_NAME" --format=custom \
  > "$BACKUP_DIR/db_$STAMP.dump"

echo "[$(date)] Yuklangan fayllar zaxirasi"
docker run --rm \
  -v smartwash_uploads:/uploads:ro \
  -v smartwash_recordings:/recordings:ro \
  -v "$BACKUP_DIR":/backup \
  alpine tar czf "/backup/files_$STAMP.tar.gz" -C / uploads recordings

# Eski nusxalarni tozalash
find "$BACKUP_DIR" -type f -mtime "+$KEEP_DAYS" -delete

echo "[$(date)] Tayyor. Hajm: $(du -sh "$BACKUP_DIR" | cut -f1)"
echo "!!! Zaxirani BOSHQA joyga ham ko'chiring (serverning o'zi yonib ketishi mumkin)."
