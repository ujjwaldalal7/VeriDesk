#!/usr/bin/env bash
# Runs on the server, after `git pull`. Deploys the image GitHub Actions built
# for the checked-out commit. Order matters: download before touching the
# database, and back the database up before migrating it.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
PORT="${BACKEND_PORT:-5000}"
cd "$(dirname "$0")"
TAG=$(git rev-parse HEAD)

compose() {
  sudo IMAGE_TAG="$TAG" BACKEND_PORT="$PORT" docker compose -f compose.prod.yaml "$@"
}

if ! compose --profile tools pull; then
  echo "Image $TAG could not be downloaded. Has the publish job on GitHub finished?" >&2
  exit 1
fi

# pg_dump rejects Prisma-only URL parameters, so keep just sslmode.
DB_URL=$(compose run --rm -T backend node -e '
  const url = new URL(process.env.DATABASE_URL);
  for (const key of [...url.searchParams.keys()]) if (key !== "sslmode") url.searchParams.delete(key);
  process.stdout.write(url.toString());
' </dev/null)
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/veridesk-$(date +%F-%H%M%S).dump"
pg_dump "$DB_URL" -Fc -f "$BACKUP"
echo "Database backed up to $BACKUP"

compose run --rm -T migrate </dev/null
compose up -d

for _ in $(seq 1 30); do
  if curl -fsS "http://localhost:$PORT/health/ready" >/dev/null 2>&1; then
    echo "Deploy succeeded: ${TAG:0:7}"
    exit 0
  fi
  sleep 2
done

echo "Health check failed. See: sudo docker compose -f compose.prod.yaml logs --tail 50" >&2
exit 1
