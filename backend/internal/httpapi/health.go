package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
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
	r.Use(securityHeaders)
	r.Use(requestLogger(logger))
	r.Get("/api/health", h.live)
	r.Get("/api/health/ready", h.ready)
	if repo != nil {
		scores := scoreHandler{repo: repo}
		playerLimiter := newIPRateLimiter(5, time.Minute)
		scoreLimiter := newIPRateLimiter(30, time.Minute)
		r.With(playerLimiter.middleware).Post("/api/players", scores.createPlayer)
		r.Get("/api/players/me", scores.currentPlayer)
		r.With(scoreLimiter.middleware).Post("/api/scores", scores.submit)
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
			tracked := &statusWriter{ResponseWriter: w}
			next.ServeHTTP(tracked, r)
			status := tracked.status
			if status == 0 {
				status = http.StatusOK
			}
			logger.InfoContext(r.Context(), "HTTP request", "request_id", middleware.GetReqID(r.Context()), "method", r.Method, "path", r.URL.Path, "status", status, "duration", time.Since(started))
		})
	}
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(status int) {
	if w.status != 0 {
		return
	}
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

func (w *statusWriter) Write(body []byte) (int, error) {
	if w.status == 0 {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(body)
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	})
}

// ipRateLimiter is intentionally process-local and bounded for this small deployment.
// X-Real-IP is trusted only because the public proxy overwrites it and the API is
// private on the Compose network. Direct callers are keyed by their socket IP.
type ipRateLimiter struct {
	mu       sync.Mutex
	limit    int
	window   time.Duration
	clients  map[string]rateWindow
	lastTrim time.Time
}

type rateWindow struct {
	started time.Time
	count   int
}

func newIPRateLimiter(limit int, window time.Duration) *ipRateLimiter {
	return &ipRateLimiter{limit: limit, window: window, clients: make(map[string]rateWindow)}
}

func (l *ipRateLimiter) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := clientIP(r)
		if !l.allow(ip, time.Now()) {
			w.Header().Set("Retry-After", strconv.Itoa(max(1, int(l.window.Seconds()))))
			writeError(w, http.StatusTooManyRequests, "rate_limited", "Too many requests. Please try again shortly.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func clientIP(r *http.Request) string {
	if forwarded := net.ParseIP(strings.TrimSpace(r.Header.Get("X-Real-IP"))); forwarded != nil {
		return forwarded.String()
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		if parsed := net.ParseIP(host); parsed != nil {
			return parsed.String()
		}
	}
	if parsed := net.ParseIP(r.RemoteAddr); parsed != nil {
		return parsed.String()
	}
	return "unknown"
}

func (l *ipRateLimiter) allow(ip string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastTrim) >= l.window || len(l.clients) >= 10000 {
		for key, value := range l.clients {
			if now.Sub(value.started) >= l.window {
				delete(l.clients, key)
			}
		}
		l.lastTrim = now
	}
	if len(l.clients) >= 10000 {
		return false
	}
	entry := l.clients[ip]
	if now.Sub(entry.started) >= l.window {
		entry = rateWindow{started: now}
	}
	if entry.count >= l.limit {
		l.clients[ip] = entry
		return false
	}
	entry.count++
	l.clients[ip] = entry
	return true
}
