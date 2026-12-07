# Project conventions

- Keep browser UI in `frontend/`, HTTP/API and domain logic in `backend/`, SQL migrations in `db/migrations/`, and container build files in `deploy/`.
- Keep Phase 1 free of game mechanics, player/score tables, authentication, and APISIX.
- Use TypeScript with strict compiler checks. Keep the landing page responsive and accessible; prefer semantic HTML and reduced-motion support.
- Keep browser game simulation in pure modules under `frontend/src/game/`; keep Canvas drawing separate from simulation and React UI. Add deterministic unit coverage for game logic.
- Use idiomatic Go, explicit dependency wiring, Chi middleware, structured `log/slog` logging, and context-aware database calls.
- Return JSON from API endpoints. Liveness must not depend on PostgreSQL; readiness must ping PostgreSQL and fail with 503 when unavailable.
- Database changes must be additive Goose migrations. Do not edit an applied migration; create a new one. No secrets or real credentials in tracked files.
- Use environment variables for runtime configuration. `.env.example` values are local-only.
- Run `npm run build` and `go test ./...` for implementation changes when the toolchain is available. Use Docker Compose for integration checks when Docker is available.
- Keep documentation and these conventions current when changing project structure or developer workflows.
