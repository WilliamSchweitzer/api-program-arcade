-- +goose Up
CREATE TABLE players (
    id UUID PRIMARY KEY,
    display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 24),
    credential_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(credential_hash) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scores (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    game_mode TEXT NOT NULL CHECK (game_mode IN ('casual', 'engineer')),
    score INTEGER NOT NULL CHECK (score >= 0),
    submission_id UUID NOT NULL,
    achieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (player_id, submission_id),
    CHECK ((game_mode = 'casual' AND score <= 10000) OR (game_mode = 'engineer' AND score <= 2500))
);

CREATE INDEX scores_leaderboard_idx ON scores (game_mode, score DESC, achieved_at ASC);

-- +goose Down
DROP TABLE scores;
DROP TABLE players;
