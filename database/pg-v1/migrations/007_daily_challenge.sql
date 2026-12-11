-- Daily challenge: one pack of 10, 20 or 30 questions per learner and day, drawn from the subjects
-- the learner is enrolled in (about 70% review, 30% new). Answers reuse study sessions so the
-- learner's question history and the daily study quest keep working; a run row holds the
-- day's result for the leaderboard.
-- The tower roadmap tables (milestones, milestone_progress, memory) are not changed.
-- Safe to run more than once. Rollback: 007_daily_challenge_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_kind_check;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_kind_check
    CHECK (kind IN ('STEP', 'MILESTONE', 'EXTREME', 'DAILY'));
ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_scope;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_scope CHECK (
    (kind = 'EXTREME' AND subject_id IS NOT NULL AND milestone_id IS NULL
        AND started_at IS NOT NULL AND step_no IS NULL)
    OR (kind = 'STEP' AND milestone_id IS NOT NULL AND subject_id IS NULL
        AND started_at IS NULL AND step_no IS NOT NULL)
    OR (kind = 'MILESTONE' AND milestone_id IS NOT NULL AND subject_id IS NULL
        AND started_at IS NULL AND step_no IS NULL)
    OR (kind = 'DAILY' AND milestone_id IS NULL AND subject_id IS NULL
        AND started_at IS NOT NULL AND step_no IS NULL)
);

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

CREATE TABLE IF NOT EXISTS daily_challenge_runs (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    challenge_date date NOT NULL,
    session_id uuid NOT NULL UNIQUE REFERENCES study_sessions (id) ON DELETE RESTRICT,
    pack_size smallint NOT NULL CHECK (pack_size IN (10, 20, 30)),
    question_count smallint NOT NULL CHECK (question_count BETWEEN 1 AND pack_size),
    review_count smallint NOT NULL CHECK (review_count BETWEEN 0 AND question_count),
    started_at timestamptz NOT NULL,
    finished_at timestamptz,
    answer_count smallint CHECK (answer_count BETWEEN 0 AND question_count),
    correct_count smallint CHECK (correct_count BETWEEN 0 AND answer_count),
    duration_seconds integer CHECK (duration_seconds >= 0),
    coins_awarded integer CHECK (coins_awarded >= 0),
    xp_awarded integer CHECK (xp_awarded >= 0),
    PRIMARY KEY (user_id, challenge_date),
    CONSTRAINT daily_challenge_runs_finished CHECK (
        (finished_at IS NULL) = (correct_count IS NULL)
        AND (finished_at IS NULL) = (answer_count IS NULL)
        AND (finished_at IS NULL) = (duration_seconds IS NULL)
        AND (finished_at IS NULL OR finished_at >= started_at)
    )
);
CREATE INDEX IF NOT EXISTS daily_challenge_runs_board_idx
    ON daily_challenge_runs (challenge_date) WHERE finished_at IS NOT NULL;

GRANT SELECT, INSERT ON daily_challenge_runs TO thaptrithuc_v1_runtime;
GRANT UPDATE (finished_at, answer_count, correct_count, duration_seconds, coins_awarded, xp_awarded)
    ON daily_challenge_runs TO thaptrithuc_v1_runtime;

COMMIT;
