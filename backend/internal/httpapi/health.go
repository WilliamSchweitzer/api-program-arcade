package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/example/api-program-arcade/backend/internal/score"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

type databasePinger interface{ Ping(context.Context) error }

type HealthHandler struct {
	db     databasePinger
	logger *slog.Logger
}
type statusResponse struct {
	Status string `json:"status"`
}

func New(db databasePinger, logger *slog.Logger) http.Handler {
	var repo score.Repository
	if scoreDB, ok := db.(score.DB); ok {
		repo = score.NewPostgres(scoreDB)
	}
	return NewWithRepository(db, repo, logger)
}

func NewWithRepository(db databasePinger, repo score.Repository, logger *slog.Logger) http.Handler {
	h := HealthHandler{db: db, logger: logger}
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, middleware.Recoverer)
	r.Use(requestLogger(logger))
	r.Get("/api/health", h.live)
	r.Get("/api/health/ready", h.ready)
	if repo != nil {
		scores := scoreHandler{repo: repo}
		r.Post("/api/players", scores.createPlayer)
		r.Get("/api/players/me", scores.currentPlayer)
		r.Post("/api/scores", scores.submit)
		r.Get("/api/leaderboards/{gameMode}", scores.leaderboard)
	}
	return r
}

func (h HealthHandler) live(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, statusResponse{Status: "ok"})
}

func (h HealthHandler) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := timeLimit(r, 2*time.Second)
	defer cancel()
	if err := h.db.Ping(ctx); err != nil {
		h.logger.WarnContext(r.Context(), "readiness check failed", "error", err)
		writeJSON(w, http.StatusServiceUnavailable, statusResponse{Status: "not_ready"})
		return
	}
	writeJSON(w, http.StatusOK, statusResponse{Status: "ready"})
}

func timeLimit(r *http.Request, d time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(r.Context(), d)
}

func writeJSON(w http.ResponseWriter, code int, body statusResponse) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		return
	}
}

func requestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			started := time.Now()
			next.ServeHTTP(w, r)
			logger.InfoContext(r.Context(), "HTTP request", "method", r.Method, "path", r.URL.Path, "duration", time.Since(started))
		})
	}
}
