package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLiveEndpoint(t *testing.T) {
	// Liveness does not need a database connection.
	r := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	w := httptest.NewRecorder()
	New(nil, slog.New(slog.NewJSONHandler(discardWriter{}, nil))).ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	var body statusResponse
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Status != "ok" {
		t.Fatalf("status body = %q, want ok", body.Status)
	}
	if got := w.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q, want nosniff", got)
	}
	if got := w.Header().Get("X-Frame-Options"); got != "DENY" {
		t.Fatalf("X-Frame-Options = %q, want DENY", got)
	}
	if got := w.Header().Get("Content-Security-Policy"); !strings.Contains(got, "default-src 'self'") {
		t.Fatalf("Content-Security-Policy = %q, want restrictive same-origin policy", got)
	}
}

func TestIPRateLimiterEnforcesWindowAndResets(t *testing.T) {
	limiter := newIPRateLimiter(2, time.Minute)
	start := time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)
	if !limiter.allow("192.0.2.1", start) || !limiter.allow("192.0.2.1", start.Add(time.Second)) {
		t.Fatal("first two requests should be allowed")
	}
	if limiter.allow("192.0.2.1", start.Add(2*time.Second)) {
		t.Fatal("third request in the window should be rejected")
	}
	if !limiter.allow("192.0.2.1", start.Add(time.Minute)) {
		t.Fatal("request at next window should be allowed")
	}
	if !limiter.allow("192.0.2.2", start.Add(time.Second)) {
		t.Fatal("limit should be isolated by client IP")
	}
}

func TestClientIPUsesValidatedProxyAddress(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "10.0.0.2:1234"
	r.Header.Set("X-Real-IP", "198.51.100.7")
	if got := clientIP(r); got != "198.51.100.7" {
		t.Fatalf("clientIP = %q, want trusted proxy address", got)
	}
	r.Header.Set("X-Real-IP", "not-an-ip")
	if got := clientIP(r); got != "10.0.0.2" {
		t.Fatalf("clientIP fallback = %q, want socket address", got)
	}
}

func TestReadyEndpoint(t *testing.T) {
	tests := []struct {
		name       string
		pingErr    error
		wantCode   int
		wantStatus string
	}{
		{name: "database responds", wantCode: http.StatusOK, wantStatus: "ready"},
		{name: "database unavailable", pingErr: errors.New("connection refused"), wantCode: http.StatusServiceUnavailable, wantStatus: "not_ready"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			logger := slog.New(slog.NewJSONHandler(discardWriter{}, nil))
			w := httptest.NewRecorder()
			New(fakePinger{err: tt.pingErr}, logger).ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/health/ready", nil))
			if w.Code != tt.wantCode {
				t.Fatalf("status = %d, want %d", w.Code, tt.wantCode)
			}
			var body statusResponse
			if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body.Status != tt.wantStatus {
				t.Fatalf("body status = %q, want %q", body.Status, tt.wantStatus)
			}
		})
	}
}

type discardWriter struct{}

func (discardWriter) Write(p []byte) (int, error) { return len(p), nil }

type fakePinger struct{ err error }

func (f fakePinger) Ping(context.Context) error { return f.err }
