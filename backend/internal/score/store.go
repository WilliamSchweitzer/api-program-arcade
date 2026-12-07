package score

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var ErrNotFound = errors.New("not found")

type Player struct {
	ID          string
	DisplayName string
}

type Score struct {
	PlayerID     string
	GameMode     string
	Value        int
	SubmissionID string
	AchievedAt   time.Time
}

type Entry struct {
	Rank        int       `json:"rank"`
	PlayerID    string    `json:"playerId"`
	DisplayName string    `json:"displayName"`
	Score       int       `json:"score"`
	AchievedAt  time.Time `json:"achievedAt"`
}

type Repository interface {
	CreatePlayer(context.Context, string, []byte) (Player, error)
	PlayerForCredential(context.Context, []byte) (Player, error)
	Submit(context.Context, Score) (Score, error)
	Leaderboard(context.Context, string, int) ([]Entry, error)
}

type DB interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

type Postgres struct{ db DB }

func NewPostgres(db DB) *Postgres { return &Postgres{db: db} }

func NewID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", fmt.Errorf("generate ID: %w", err)
	}
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	encoded := hex.EncodeToString(b[:])
	return encoded[:8] + "-" + encoded[8:12] + "-" + encoded[12:16] + "-" + encoded[16:20] + "-" + encoded[20:], nil
}

func NewCredential() (string, []byte, error) {
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", nil, fmt.Errorf("generate player credential: %w", err)
	}
	token := hex.EncodeToString(raw[:])
	hash := sha256.Sum256([]byte(token))
	return token, hash[:], nil
}

func CredentialHash(token string) []byte {
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}

func (p *Postgres) CreatePlayer(ctx context.Context, name string, hash []byte) (Player, error) {
	id, err := NewID()
	if err != nil {
		return Player{}, err
	}
	var player Player
	err = p.db.QueryRow(ctx, `INSERT INTO players (id, display_name, credential_hash)
		VALUES ($1, $2, $3) RETURNING id::text, display_name`, id, name, hash).Scan(&player.ID, &player.DisplayName)
	return player, err
}

func (p *Postgres) PlayerForCredential(ctx context.Context, hash []byte) (Player, error) {
	var player Player
	err := p.db.QueryRow(ctx, `SELECT id::text, display_name FROM players WHERE credential_hash = $1`, hash).Scan(&player.ID, &player.DisplayName)
	if errors.Is(err, pgx.ErrNoRows) {
		return Player{}, ErrNotFound
	}
	return player, err
}

func (p *Postgres) Submit(ctx context.Context, s Score) (Score, error) {
	const insert = `INSERT INTO scores (player_id, game_mode, score, submission_id)
		VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, submission_id) DO NOTHING
		RETURNING player_id::text, game_mode, score, submission_id::text, achieved_at`
	err := p.db.QueryRow(ctx, insert, s.PlayerID, s.GameMode, s.Value, s.SubmissionID).Scan(&s.PlayerID, &s.GameMode, &s.Value, &s.SubmissionID, &s.AchievedAt)
	if err == nil {
		return s, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return Score{}, err
	}
	// A retry with the same id returns its original receipt, even if a caller
	// accidentally resends a different payload.
	err = p.db.QueryRow(ctx, `SELECT player_id::text, game_mode, score, submission_id::text, achieved_at
		FROM scores WHERE player_id = $1 AND submission_id = $2`, s.PlayerID, s.SubmissionID).Scan(&s.PlayerID, &s.GameMode, &s.Value, &s.SubmissionID, &s.AchievedAt)
	return s, err
}

func (p *Postgres) Leaderboard(ctx context.Context, mode string, limit int) ([]Entry, error) {
	rows, err := p.db.Query(ctx, `WITH best AS (
		SELECT player_id, game_mode, score, achieved_at,
			ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY score DESC, achieved_at ASC) AS player_row
		FROM scores WHERE game_mode = $1
	), ranked AS (
		SELECT player_id, score, achieved_at, RANK() OVER (ORDER BY score DESC) AS rank
		FROM best WHERE player_row = 1
	)
	SELECT r.rank, p.id::text, p.display_name, r.score, r.achieved_at
	FROM ranked r JOIN players p ON p.id = r.player_id
	ORDER BY r.score DESC, r.achieved_at ASC LIMIT $2`, mode, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	entries := make([]Entry, 0)
	for rows.Next() {
		var e Entry
		if err := rows.Scan(&e.Rank, &e.PlayerID, &e.DisplayName, &e.Score, &e.AchievedAt); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}
