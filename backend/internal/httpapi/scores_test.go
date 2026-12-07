package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/example/api-program-arcade/backend/internal/score"
)

type memoryScores struct {
	player  score.Player
	hash    []byte
	last    score.Score
	entries []score.Entry
}

func (m *memoryScores) CreatePlayer(_ context.Context, name string, hash []byte) (score.Player, error) {
	m.player = score.Player{ID: "123e4567-e89b-42d3-a456-426614174000", DisplayName: name}
	m.hash = append([]byte(nil), hash...)
	return m.player, nil
}
func (m *memoryScores) PlayerForCredential(_ context.Context, hash []byte) (score.Player, error) {
	if string(hash) != string(m.hash) || m.player.ID == "" {
		return score.Player{}, score.ErrNotFound
	}
	return m.player, nil
}
func (m *memoryScores) Submit(_ context.Context, value score.Score) (score.Score, error) {
	value.AchievedAt = time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)
	m.last = value
	return value, nil
}
func (m *memoryScores) Leaderboard(_ context.Context, mode string, _ int) ([]score.Entry, error) {
	if mode == "casual" {
		return m.entries, nil
	}
	return []score.Entry{}, nil
}

func newScoresAPI(repo score.Repository) http.Handler {
	return NewWithRepository(fakePinger{}, repo, slog.New(slog.NewJSONHandler(discardWriter{}, nil)))
}

func TestCreatePlayerReturnsOneTimeCredentialAndTrimsName(t *testing.T) {
	repo := &memoryScores{}
	w := httptest.NewRecorder()
	newScoresAPI(repo).ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/players", strings.NewReader(`{"displayName":"  Ada  "}`)))
	if w.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", w.Code, w.Body.String())
	}
	var body playerResponse
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.DisplayName != "Ada" || len(body.Token) != 64 {
		t.Fatalf("response = %#v, expected trimmed name and token", body)
	}
	if string(repo.hash) == body.Token {
		t.Fatal("stored credential must be hashed")
	}
}

func TestCreatePlayerNormalizesUnicodeName(t *testing.T) {
	repo := &memoryScores{}
	w := httptest.NewRecorder()
	name := "Cafe\u0301"
	newScoresAPI(repo).ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/players", strings.NewReader(`{"displayName":"`+name+`"}`)))
	if w.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", w.Code, w.Body.String())
	}
	if repo.player.DisplayName != "Café" {
		t.Fatalf("stored display name = %q, want NFC normalized name", repo.player.DisplayName)
	}
}

func TestPlayerNameValidation(t *testing.T) {
	for _, name := range []string{"", "   ", strings.Repeat("x", 25), "line\nbreak"} {
		t.Run(name, func(t *testing.T) {
			w := httptest.NewRecorder()
			newScoresAPI(&memoryScores{}).ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/players", strings.NewReader(`{"displayName":`+mustJSON(name)+`}`)))
			if w.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400", w.Code)
			}
		})
	}
}

func TestSubmitValidatesAndBindsScoreToBearerPlayer(t *testing.T) {
	repo := &memoryScores{player: score.Player{ID: "123e4567-e89b-42d3-a456-426614174000", DisplayName: "Ada"}, hash: score.CredentialHash("secret")}
	request := func(body string, authorization string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/api/scores", strings.NewReader(body))
		r.Header.Set("Authorization", authorization)
		w := httptest.NewRecorder()
		newScoresAPI(repo).ServeHTTP(w, r)
		return w
	}
	valid := `{"gameMode":"engineer","score":2325,"submissionId":"123e4567-e89b-42d3-a456-426614174001"}`
	w := request(valid, "Bearer secret")
	if w.Code != http.StatusCreated {
		t.Fatalf("valid status = %d: %s", w.Code, w.Body.String())
	}
	if repo.last.PlayerID != repo.player.ID {
		t.Fatalf("player id = %q, want credential owner %q", repo.last.PlayerID, repo.player.ID)
	}
	for _, body := range []string{
		`{"gameMode":"unknown","score":1,"submissionId":"123e4567-e89b-42d3-a456-426614174001"}`,
		`{"gameMode":"engineer","score":2326,"submissionId":"123e4567-e89b-42d3-a456-426614174001"}`,
		`{"gameMode":"casual","score":-1,"submissionId":"123e4567-e89b-42d3-a456-426614174001"}`,
		`{"gameMode":"casual","score":1,"submissionId":"bad"}`,
		`{"gameMode":"casual","score":1,"submissionId":"123e4567-e89b-42d3-a456-426614174001","playerId":"spoof"}`,
	} {
		if got := request(body, "Bearer secret").Code; got != http.StatusBadRequest {
			t.Errorf("invalid body status = %d, want 400: %s", got, body)
		}
	}
	if got := request(valid, "").Code; got != http.StatusUnauthorized {
		t.Fatalf("missing credential status = %d, want 401", got)
	}
}

func TestCurrentPlayerAndLeaderboardResponses(t *testing.T) {
	repo := &memoryScores{player: score.Player{ID: "123e4567-e89b-42d3-a456-426614174000", DisplayName: "Ada"}, hash: score.CredentialHash("secret"), entries: []score.Entry{{Rank: 1, PlayerID: "123e4567-e89b-42d3-a456-426614174000", DisplayName: "Ada", Score: 9}}}
	handler := newScoresAPI(repo)
	me := httptest.NewRequest(http.MethodGet, "/api/players/me", nil)
	me.Header.Set("Authorization", "Bearer secret")
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, me)
	if w.Code != http.StatusOK || strings.Contains(w.Body.String(), "token") {
		t.Fatalf("me response = %d %s", w.Code, w.Body.String())
	}
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/leaderboards/casual", nil))
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"score":9`) {
		t.Fatalf("leaderboard response = %d %s", w.Code, w.Body.String())
	}
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/leaderboards/engineer?limit=101", nil))
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid limit status = %d, want 400", w.Code)
	}
}

func TestUnknownCredentialIsUnauthorized(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, "/api/players/me", nil)
	r.Header.Set("Authorization", "Bearer unknown")
	newScoresAPI(&memoryScores{}).ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", w.Code)
	}
}

func mustJSON(value string) string {
	encoded, err := json.Marshal(value)
	if err != nil {
		panic(err)
	}
	return string(encoded)
}
