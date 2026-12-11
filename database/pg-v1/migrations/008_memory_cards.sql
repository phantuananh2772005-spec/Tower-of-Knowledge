-- Memory cards (Lật Thẻ Trí Nhớ): finished games and their rewards. A board is built from the
-- matching, fill-blank and multiple-choice questions of the milestones the learner has reached.
-- The tower roadmap tables are not changed. Safe to run more than once.
-- Rollback: 008_memory_cards_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD', 'MEMORY_GAME_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

CREATE TABLE IF NOT EXISTS memory_game_runs (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    subject_id uuid REFERENCES subjects (id) ON DELETE RESTRICT,
    play_date date NOT NULL,
    pair_count smallint NOT NULL CHECK (pair_count BETWEEN 3 AND 12),
    moves smallint NOT NULL CHECK (moves >= pair_count),
    duration_seconds integer NOT NULL CHECK (duration_seconds >= 0),
    coins_awarded integer NOT NULL CHECK (coins_awarded >= 0),
    xp_awarded integer NOT NULL CHECK (xp_awarded >= 0),
    finished_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_game_runs_user_day_idx ON memory_game_runs (user_id, play_date);

GRANT SELECT, INSERT ON memory_game_runs TO thaptrithuc_v1_runtime;

COMMIT;
