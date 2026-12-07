package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"

	"github.com/example/api-program-arcade/backend/internal/score"
	"github.com/go-chi/chi/v5"
)

const maxRequestBytes = 4096

type scoreHandler struct{ repo score.Repository }

type playerRequest struct {
	DisplayName string `json:"displayName"`
}

type playerResponse struct {
	PlayerID    string `json:"playerId"`
	DisplayName string `json:"displayName"`
	Token       string `json:"token,omitempty"`
}

type scoreRequest struct {
	GameMode     string `json:"gameMode"`
	Score        *int   `json:"score"`
	SubmissionID string `json:"submissionId"`
}

type scoreReceipt struct {
	GameMode     string    `json:"gameMode"`
	Score        int       `json:"score"`
	SubmissionID string    `json:"submissionId"`
	AchievedAt   time.Time `json:"achievedAt"`
}

type leaderboardResponse struct {
	GameMode string        `json:"gameMode"`
	Entries  []score.Entry `json:"entries"`
}

func (h scoreHandler) createPlayer(w http.ResponseWriter, r *http.Request) {
	var req playerRequest
	if !decodeJSON(w, r, &req) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Request body must be a valid JSON object.")
		return
	}
	name := norm.NFC.String(strings.TrimSpace(req.DisplayName))
	if err := validateDisplayName(name); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_display_name", err.Error())
		return
	}
	token, hash, err := score.NewCredential()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create player.")
		return
	}
	ctx, cancel := timeLimit(r, 3*time.Second)
	defer cancel()
	player, err := h.repo.CreatePlayer(ctx, name, hash)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create player.")
		return
	}
	writeJSONBody(w, http.StatusCreated, playerResponse{PlayerID: player.ID, DisplayName: player.DisplayName, Token: token})
}

func (h scoreHandler) currentPlayer(w http.ResponseWriter, r *http.Request) {
	player, ok := h.authenticatedPlayer(w, r)
	if !ok {
		return
	}
	writeJSONBody(w, http.StatusOK, playerResponse{PlayerID: player.ID, DisplayName: player.DisplayName})
}

func (h scoreHandler) submit(w http.ResponseWriter, r *http.Request) {
	player, ok := h.authenticatedPlayer(w, r)
	if !ok {
		return
	}
	var req scoreRequest
	if !decodeJSON(w, r, &req) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Request body must be a valid JSON object.")
		return
	}
	if req.GameMode != "casual" && req.GameMode != "engineer" {
		writeError(w, http.StatusBadRequest, "invalid_game_mode", "gameMode must be casual or engineer.")
		return
	}
	if req.Score == nil || *req.Score < 0 {
		writeError(w, http.StatusBadRequest, "invalid_score", "score must be a non-negative integer.")
		return
	}
	max := 10000
	if req.GameMode == "engineer" {
		max = 2325
	}
	if *req.Score > max {
		writeError(w, http.StatusBadRequest, "invalid_score", fmt.Sprintf("score must not exceed %d for %s mode.", max, req.GameMode))
		return
	}
	if !validUUID(req.SubmissionID) {
		writeError(w, http.StatusBadRequest, "invalid_submission_id", "submissionId must be a UUID.")
		return
	}
	ctx, cancel := timeLimit(r, 3*time.Second)
	defer cancel()
	receipt, err := h.repo.Submit(ctx, score.Score{PlayerID: player.ID, GameMode: req.GameMode, Value: *req.Score, SubmissionID: req.SubmissionID})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to save score.")
		return
	}
	writeJSONBody(w, http.StatusCreated, scoreReceipt{GameMode: receipt.GameMode, Score: receipt.Value, SubmissionID: receipt.SubmissionID, AchievedAt: receipt.AchievedAt})
}

func (h scoreHandler) leaderboard(w http.ResponseWriter, r *http.Request) {
	mode := chi.URLParam(r, "gameMode")
	if mode != "casual" && mode != "engineer" {
		writeError(w, http.StatusBadRequest, "invalid_game_mode", "gameMode must be casual or engineer.")
		return
	}
	limit := 20
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 100 {
			writeError(w, http.StatusBadRequest, "invalid_limit", "limit must be an integer from 1 to 100.")
			return
		}
		limit = parsed
	}
	ctx, cancel := timeLimit(r, 3*time.Second)
	defer cancel()
	entries, err := h.repo.Leaderboard(ctx, mode, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to retrieve leaderboard.")
		return
	}
	if entries == nil {
		entries = []score.Entry{}
	}
	writeJSONBody(w, http.StatusOK, leaderboardResponse{GameMode: mode, Entries: entries})
}

func (h scoreHandler) authenticatedPlayer(w http.ResponseWriter, r *http.Request) (score.Player, bool) {
	parts := strings.Fields(r.Header.Get("Authorization"))
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || parts[1] == "" || len(parts[1]) > 128 {
		writeError(w, http.StatusUnauthorized, "unauthorized", "A valid player bearer token is required.")
		return score.Player{}, false
	}
	ctx, cancel := timeLimit(r, 3*time.Second)
	defer cancel()
	player, err := h.repo.PlayerForCredential(ctx, score.CredentialHash(parts[1]))
	if errors.Is(err, score.ErrNotFound) || err == nil && player.ID == "" {
		writeError(w, http.StatusUnauthorized, "unauthorized", "A valid player bearer token is required.")
		return score.Player{}, false
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to verify player.")
		return score.Player{}, false
	}
	return player, true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxRequestBytes))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return false
	}
	var extra any
	return decoder.Decode(&extra) == io.EOF
}

func validateDisplayName(name string) error {
	if !utf8.ValidString(name) || len([]rune(name)) < 1 || len([]rune(name)) > 24 {
		return errors.New("displayName must contain 1 to 24 characters.")
	}
	for _, r := range name {
		if unicode.IsControl(r) {
			return errors.New("displayName cannot contain control characters.")
		}
	}
	return nil
}

func validUUID(value string) bool {
	if len(value) != 36 || value[8] != '-' || value[13] != '-' || value[18] != '-' || value[23] != '-' {
		return false
	}
	for i, r := range value {
		if i == 8 || i == 13 || i == 18 || i == 23 {
			continue
		}
		if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F') {
			return false
		}
	}
	return true
}

func writeJSONBody(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

type errorResponse struct {
	Error apiError `json:"error"`
}
type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSONBody(w, status, errorResponse{Error: apiError{Code: code, Message: message}})
}
