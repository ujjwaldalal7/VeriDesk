# Running, testing and deploying VeriDesk

Run the `docker compose` commands inside this `deploy/` folder and everything
else from the repository root.

## Run on your PC with Docker

```bash
cd deploy
docker compose run --rm migrate      # first time, and after new migrations
docker compose up --build            # open http://localhost:8080
```

Settings come from `backend/.env`, the same file `npm run dev` uses. There is no
database container: the backend uses the PostgreSQL in `DATABASE_URL`, and
`localhost` there is translated so it still means your PC. Add
`--scale backend=3` to run several backend copies.

## Run the production backend with Docker (optional)

The data stays in Azure PostgreSQL. The container reads the same `backend/.env`
that the systemd service uses. The server needs Docker with Compose v2.

GitHub Actions builds the image after each push to `main` and publishes it to
`ghcr.io/ujjwaldalal7/veridesk-backend`. The server only downloads it, because
building needs more memory than a small VM has. The package must be public, or
the server must be logged in with `docker login ghcr.io`.

In `backend/.env`, put a value containing `$` in single quotes, or Compose
treats the `$` as a variable.

1. Back up the database with `pg_dump`.
2. Try it beside the live service, on another port:

   ```bash
   docker compose -f compose.prod.yaml pull backend
   BACKEND_PORT=5001 docker compose -f compose.prod.yaml up -d
   curl http://localhost:5001/health/ready     # expect "database":"up"
   ```

   This copy uses the live database, so only do read checks.
3. Apply pending migrations, if there are any:
   `docker compose -f compose.prod.yaml run --rm migrate`
4. Switch over. 5000 must be the port in the Nginx config:

   ```bash
   sudo systemctl disable --now veristaff-backend
   docker compose -f compose.prod.yaml up -d
   curl http://localhost:5000/health/ready
   ```

Later releases: `git pull --ff-only origin main`, then `pull backend`, `run --rm
migrate` if there are new migrations, and `up -d`, as above. To run an older
version, put `IMAGE_TAG=<full commit id>` before the `up -d` command.

To go back to systemd:

```bash
docker compose -f compose.prod.yaml down
sudo systemctl enable --now veristaff-backend
```

`deploy/deploy.sh` and the deploy workflow restart the systemd service. Change
them before using them with the container.

## Tests

The tests need a disposable PostgreSQL whose database name ends in `_test`.
They refuse to run against anything else.

```bash
docker run -d --name veridesk-test-db -p 127.0.0.1:55432:5432 \
  -e POSTGRES_USER=veridesk -e POSTGRES_PASSWORD=veridesk \
  -e POSTGRES_DB=veridesk_test postgres:17-alpine
docker run -d --name veridesk-test-redis -p 127.0.0.1:56379:6379 redis:7-alpine

cd backend
TEST_REDIS_URL=redis://localhost:56379 npm test
```

Without `TEST_REDIS_URL` the email queue test is skipped.

## CI (GitHub Actions)

`.github/workflows/ci.yml` runs on pull requests and on `back-dev`: type check,
tests and build for the backend, lint and build for the frontend, then both
Docker images.

## CD to the server

`.github/workflows/deploy.yml` runs on `main`. It runs CI, then connects to the
server and runs `deploy/deploy.sh`: install, build, back up the database, apply
migrations, restart, health check. The frontend is deployed by Vercel.

It stays off until you complete this setup.

1. **Deploy key.** Create a new SSH key pair used only for deployment. Add the
   public key to `~/.ssh/authorized_keys` on the server.
2. **Restart permission.** With `sudo visudo -f /etc/sudoers.d/veridesk-deploy`:

   ```
   <server-user> ALL=(root) NOPASSWD: /usr/bin/systemctl restart veristaff-backend
   ```

3. **Network.** Port 22 must accept connections from GitHub's runners. If SSH
   is restricted to your own address, keep it that way and deploy by hand:
   `git pull --ff-only origin main && bash deploy/deploy.sh`.
4. **GitHub settings** (Settings, Secrets and variables, Actions):

   | Type | Name | Value |
   |---|---|---|
   | Secret | `VM_HOST` | server address |
   | Secret | `VM_USER` | server user |
   | Secret | `VM_SSH_KEY` | private deploy key |
   | Secret | `VM_KNOWN_HOSTS` | output of `ssh-keyscan <server address>`, checked against the server's fingerprint |
   | Variable | `DEPLOY_ENABLED` | `true` |
   | Variable | `APP_DIR` | repository folder on the server, default `VeriStaff` |

5. Optional: add a required reviewer to the `production` environment, so each
   deploy waits for approval.

`pg_dump` on the server must be at least the database's major version. Backups
are written to `~/backups`; delete old ones from time to time.

## Before the first deploy of this version

- **Nginx must forward the visitor's address**, or every visitor shares one
  rate limit:

  ```
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  ```

- **Redis is optional.** Without `REDIS_URL` in `backend/.env`, emails are sent
  inside the request as before. With it, failed emails are retried up to five
  times and rate limits are shared between backend copies.
- Logs are now one JSON line per request (`journalctl -u veristaff-backend`).
  `LOG_LEVEL` sets the detail.

## Rolling back

Check out the previous commit on the server, run `npm ci`,
`npx prisma generate` and `npm run build` in `backend/`, then restart the
service. Restore a database backup only if a migration damaged data, because it
discards everything written since.
