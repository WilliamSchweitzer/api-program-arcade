# API Program Arcade

API Program Arcade is a browser based arcade experience. Casual Mode runs fully in the React/Vite client; the Go API, PostgreSQL schema foundation, and local Docker Compose setup continue to provide health checks and infrastructure only.

## Architecture

- `frontend/`: React + TypeScript application built by Vite. The Compose frontend container serves the static build with Nginx and proxies `/api` to the backend; Vite handles the standalone local development server.
- `frontend/src/game/`: Casual Mode simulation, physics, obstacle generation, collision detection, scoring, difficulty, canvas renderer, and React screen integration.
- `backend/`: Go HTTP API using Chi. It owns health checks and database connectivity.
- `db/migrations/`: Goose SQL migrations. The initial migration establishes only a schema version baseline; no game tables are created.
- `deploy/`: Container build files. `compose.yaml` at the root ties local services together.

The browser calls the API at `/api`. Vite proxies that path during standalone development, and the Nginx container proxies it in Compose. Compose keeps PostgreSQL on the private application network and persists its data in a named volume.

## Prerequisites

- Docker Engine with Docker Compose v2
- Git
- (Optional for running outside containers) Go 1.27+, Node.js 26+, and npm

## Local setup

1. Copy `.env.example` to `.env` and adjust values if needed. The supplied values are for local development only.
2. Start the stack: `docker compose up --build`.
3. Open [http://localhost:5173](http://localhost:5173). Requests under `/api` are proxied to the backend.
4. Apply the initial database migration in another terminal: `docker compose run --build --rm migrate`.

Stop with `docker compose down`. To also remove the local database volume, use `docker compose down -v` (this deletes local database data).

### Migrations

Migrations are run explicitly, not automatically at API startup. Run `docker compose run --build --rm migrate` after starting the database and whenever new migrations are added. The `migrate` service uses the same environment values and waits for database health. To run Goose on the host, install Goose and run `goose -dir db/migrations postgres "$DATABASE_URL" up` with `DATABASE_URL` set.

### Environment variables

| Variable | Purpose | Local default |
| --- | --- | --- |
| `POSTGRES_DB` | Database name | `arcade` |
| `POSTGRES_USER` | Database user | `arcade` |
| `POSTGRES_PASSWORD` | Local database password | `local-dev-only` |
| `DATABASE_URL` | Backend/Goose PostgreSQL connection string | Compose-generated from the values above |
| `API_ADDR` | Backend listen address | `:8080` |
| `VITE_API_TARGET` | Vite development proxy target | `http://backend:8080` |
| `WEB_PORT` | Host port for the frontend | `5173` |
| `API_PORT` | Host port for the API | `8080` |

Do not use the example credentials outside local development. Do not commit `.env` files.

## Health endpoints

- `GET /api/health` returns `{"status":"ok"}` while the API process is serving requests.
- `GET /api/health/ready` returns `{"status":"ready"}` when PostgreSQL responds to a ping, or HTTP 503 when it cannot.

Try them at `http://localhost:8080/api/health` and `http://localhost:8080/api/health/ready`.

## Development without Compose

Start PostgreSQL separately, set `DATABASE_URL`, then run `cd backend && go run ./cmd/api`. For the frontend, set `VITE_API_TARGET=http://localhost:8080`, then run `cd frontend && npm ci && npm run dev`.

## Checks

- Frontend: `cd frontend && npm ci && npm test && npm run build`
- Backend: `cd backend && go test ./...`
- Compose: `docker compose config` and `docker compose up --build`

## Casual Mode

Start the app with `docker compose up --build` and choose **Casual mode**, or run the frontend locally with `cd frontend && npm ci && npm run dev`. The game runs entirely in the browser and stores no scores.

- Controls: Space, Up arrow, mouse click, or touch to flap. Use **Back to arcade** to return to mode selection.
- Pass between 401 Unauthorized, 403 Forbidden, 429 Rate Limited, 500 Server Error, and 504 Gateway Timeout obstacle pairs.
- Gravity pulls the request packet down; each input applies an upward impulse. Hitting an obstacle or the playfield boundary ends the run.
- Each passed obstacle pair adds one point. As the score rises, obstacles speed up, gaps narrow, and spawn intervals shorten within configured limits.

## Checks

- Frontend tests: `cd frontend && npm test`
- Frontend build: `cd frontend && npm run build`
- Backend: `cd backend && go test ./...`
- Compose configuration: `docker compose config`

Casual Mode is client-side only. There is no authentication, persistent score storage, leaderboard, or Engineer Mode yet.
