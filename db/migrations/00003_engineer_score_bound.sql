-- +goose Up
ALTER TABLE scores DROP CONSTRAINT scores_check;
ALTER TABLE scores ADD CONSTRAINT scores_mode_score_bound CHECK (
    (game_mode = 'casual' AND score <= 10000) OR
    (game_mode = 'engineer' AND score <= 2325)
);

-- +goose Down
ALTER TABLE scores DROP CONSTRAINT scores_mode_score_bound;
ALTER TABLE scores ADD CHECK (
    (game_mode = 'casual' AND score <= 10000) OR
    (game_mode = 'engineer' AND score <= 2500)
);
