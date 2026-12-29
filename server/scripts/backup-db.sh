#!/usr/bin/env bash
# 数据库迁移前备份脚本（PostgreSQL / Supabase）
# 用法：
#   DATABASE_URL="postgresql://..." bash server/scripts/backup-db.sh
# 或：
#   PGHOST=... PGPORT=5432 PGUSER=... PGPASSWORD=... PGDATABASE=... bash server/scripts/backup-db.sh
# 备份文件默认保存到 server/backups/（已在 .gitignore 中忽略，不提交到 Git）
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$BACKUP_DIR/campus-food-before-migration-$STAMP.dump"

if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump -Fc "$DATABASE_URL" -f "$TARGET"
else
  : "${PGHOST:?请设置 PGHOST 或 DATABASE_URL}"
  : "${PGUSER:?请设置 PGUSER 或 DATABASE_URL}"
  : "${PGDATABASE:?请设置 PGDATABASE 或 DATABASE_URL}"
  pg_dump -Fc -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "$PGDATABASE" -f "$TARGET"
fi

echo "备份完成：$TARGET"
