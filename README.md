# API Program Arcade

API Program Arcade is a browser based arcade experience with two client-side games and persistent leaderboards backed by the Go API and PostgreSQL.

## Architecture

- `frontend/`: React + TypeScript application built by Vite. The Compose frontend container serves the static build with Nginx and proxies `/api` to the backend; Vite handles the standalone local development server.
- `frontend/src/game/`: Casual Mode simulation, physics, obstacle generation, collision detection, scoring, difficulty, canvas renderer, and React screen integration.
- `frontend/src/engineer/`: Engineer Mode quiz selection, scoring, and React screen integration.
- `frontend/src/leaderboard/`: API client, player session handling, and shared leaderboard UI.
- `backend/`: Go HTTP API using Chi. It owns health checks, anonymous player credentials, score validation, persistence, and leaderboard queries.
- `db/migrations/`: Additive Goose migrations for the schema baseline and leaderboard tables.
- `deploy/`: Container build files. `compose.yaml` at the root ties local services together.

The browser calls the API at `/api`. Vite proxies that path during standalone development, and the Nginx container proxies it in Compose. Compose keeps PostgreSQL and the API on the private application network and persists database files in a named volume. Compose publishes only the frontend, bound to loopback by default; a host-level HTTPS reverse proxy can forward to it.

## Prerequisites

- Docker Engine with Docker Compose v2
- Git
- (Optional for running outside containers) Go 1.27+, Node.js 26+, and npm

## Local setup

1. Copy `.env.example` to `.env`. These credentials are local-only; use unique production credentials before deployment.
2. Start the stack: `docker compose up --build`.
3. Open [http://localhost:5173](http://localhost:5173). Requests under `/api` are proxied to the backend.
4. Apply database migrations in another terminal: `docker compose run --build --rm migrate`.

Stop with `docker compose down`. To also remove the local database volume, use `docker compose down -v` (this deletes local database data).

### Migrations

Migrations are run explicitly, not automatically at API startup. Run `docker compose run --build --rm migrate` after starting the database and whenever new migrations are added. The `migrate` service uses `MIGRATION_DATABASE_URL` and waits for database health. Back up production data before migrations and verify migration success before rolling out the API. To run Goose on the host, install Goose and use the migration connection string.

The PostgreSQL container initializes a separate `APP_DB_USER` with table read/insert permissions for the API; the migration user owns the database schema. `deploy/init-db.sh` runs only when PostgreSQL initializes an empty data directory. If upgrading an existing volume, provision the runtime role and grants manually before changing `DATABASE_URL`; do not delete the volume to rerun initialization.

### Environment variables

| Variable | Purpose | Local default |
| --- | --- | --- |
| `POSTGRES_DB` | Database name | `arcade` |
| `MIGRATION_DB_USER` | Database owner and migration user | `arcade_admin` |
| `MIGRATION_DB_PASSWORD` | Local migration-user password | `local_admin_dev_only` |
| `APP_DB_USER` | Restricted runtime API database user | `arcade_app` |
| `APP_DB_PASSWORD` | Local runtime-user password | `local_app_dev_only` |
| `DATABASE_URL` | Runtime API PostgreSQL connection string | `.env.example` local value |
| `MIGRATION_DATABASE_URL` | Goose migration connection string | `.env.example` local value |
| `API_ADDR` | Backend listen address | `:8080` |
| `VITE_API_TARGET` | Vite development proxy target | `http://backend:8080` |
| `VITE_BASE_PATH` | Public path prefix for frontend assets and API requests | `/` |
| `WEB_BIND_ADDRESS` | Host interface for the frontend port | `127.0.0.1` |
| `WEB_PORT` | Host port for the frontend | `5173` |

No additional runtime configuration is needed for leaderboards.

The Compose file requires these values rather than falling back to known credentials. Do not use the example credentials outside local development. Do not commit `.env` files. For production, bind the frontend to loopback and terminate HTTPS at a host reverse proxy; do not expose the frontend port or backend port directly to the public internet. Configure the TLS proxy to overwrite `X-Real-IP` with the client address; the Nginx frontend forwards that value to the API rate limiter. Preserve this trust boundary by keeping the frontend listener private.

To host the arcade below a path such as `/arcade/`, set `VITE_BASE_PATH=/arcade/` and pass the same path through the host reverse proxy while stripping that prefix upstream. The frontend then serves assets below `/arcade/` and sends API calls to `/arcade/api/`, which the proxy forwards to the app's private frontend container. Keep the Compose frontend bound to `127.0.0.1` on an unused host port.

## Health endpoints

- `GET /api/health` returns `{"status":"ok"}` while the API process is serving requests.
- `GET /api/health/ready` returns `{"status":"ready"}` when PostgreSQL responds to a ping, or HTTP 503 when it cannot.

Try them through the local frontend proxy at `http://localhost:5173/api/health` and `http://localhost:5173/api/health/ready`. When running the Go API outside Compose, its default direct health URLs remain on port 8080.

## Player identity and scores

The arcade uses anonymous player profiles. Create one with `POST /api/players` and a JSON body such as `{"displayName":"Ada"}`. The response contains a `playerId`, a trimmed, Unicode-normalized display name, and a random `token` shown only at creation. The browser stores this credential locally. To use the same player on another device, reveal and copy the recovery token from **Recovery options**, then import it on that device. Anyone with the token can submit scores as that player, so keep it private. Duplicate display names are allowed.

Scores require the player's bearer token. For example:

```http
POST /api/scores
Authorization: Bearer <player-token>
Content-Type: application/json

{"gameMode":"casual","score":12,"submissionId":"123e4567-e89b-42d3-a456-426614174001"}
```

`gameMode` is `casual` or `engineer`; scores must be non-negative integers and are capped at 10,000 for Casual and 2,325 for Engineer (the maximum from ten perfect questions at maximum speed and streak bonuses). `submissionId` is a UUID generated once per run and makes retries idempotent. `GET /api/players/me` verifies an imported credential and returns the player profile without returning the credential. `GET /api/leaderboards/{gameMode}?limit=50` returns each player's best score in that mode, ordered from highest score with earlier achievement as the tie-breaker. The limit defaults to 20 and can range from 1 to 100. Empty leaderboards return an empty `entries` array.

The server validates payloads, score bounds, player credentials, and duplicate run IDs. It cannot verify a browser game simulation: a modified client can submit fabricated scores within the bounds. This MVP is suitable for a friendly arcade, not a prize or adversarial competition. Stronger verification would require server-authoritative game logic or signed run evidence, and authenticated accounts would be needed for managed identity recovery.

## Development without Compose

Start PostgreSQL separately, set `DATABASE_URL`, then run `cd backend && go run ./cmd/api`. For the frontend, set `VITE_API_TARGET=http://localhost:8080`, then run `cd frontend && npm ci && npm run dev`.

## Casual Mode

Start the app with `docker compose up --build`, create or import a player, and choose **Casual mode**, or run the frontend locally with `cd frontend && npm ci && npm run dev`. Runs are simulated in the browser and submitted to the API when they end.

- Controls: Space, Up arrow, mouse click, or touch to flap. Use **Back to arcade** to return to mode selection.
- Pass between 401 Unauthorized, 403 Forbidden, 429 Rate Limited, 500 Server Error, and 504 Gateway Timeout obstacle pairs.
- Gravity pulls the request packet down; each input applies an upward impulse. Hitting an obstacle or the playfield boundary ends the run.
- Each passed obstacle pair adds one point. As the score rises, obstacles speed up, gaps narrow, and spawn intervals shorten within configured limits.

## Engineer Mode

Engineer Mode presents ten timed technical questions per run. It submits the final score when the results screen appears. The leaderboard page shows separate rankings for Casual and Engineer modes.

## Checks

- Frontend tests: `cd frontend && npm test`
- Frontend production build: `cd frontend && npm run build`
- Backend tests: `cd backend && go test ./...`
- Compose configuration: `docker compose config`
- Full local stack: `docker compose up --build`, then apply migrations with `docker compose run --build --rm migrate`
