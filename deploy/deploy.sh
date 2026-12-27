#!/usr/bin/env bash
# Runs on the server, after `git pull`. Order matters: build before touching the
# database, and back the database up before migrating it.
set -euo pipefail

SERVICE="${SERVICE:-veristaff-backend}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
cd "$(dirname "$0")/../backend"

npm ci
npx prisma generate
npm run build

# pg_dump rejects Prisma-only URL parameters, so keep just sslmode.
DB_URL=$(node -e '
  require("dotenv").config({ quiet: true });
  const url = new URL(process.env.DATABASE_URL);
  for (const key of [...url.searchParams.keys()]) if (key !== "sslmode") url.searchParams.delete(key);
  process.stdout.write(url.toString());
')
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/veridesk-$(date +%F-%H%M%S).dump"
pg_dump "$DB_URL" -Fc -f "$BACKUP"
echo "Database backed up to $BACKUP"

npx prisma migrate deploy
sudo systemctl restart "$SERVICE"

PORT=$(node -e 'require("dotenv").config({ quiet: true }); process.stdout.write(process.env.PORT || "5000")')
for _ in $(seq 1 30); do
  if curl -fsS "http://localhost:$PORT/health/ready" >/dev/null 2>&1; then
    echo "Deploy succeeded: $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 2
done

echo "Health check failed. See: journalctl -u $SERVICE -n 50" >&2
exit 1
