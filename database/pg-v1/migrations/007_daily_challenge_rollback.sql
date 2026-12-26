-- Rollback of 007_daily_challenge.sql. Deletes daily runs and their sessions; refuses if rewards were paid.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

-- Coin rewards already paid stay in the ledger; refuse the rollback instead of rewriting history.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM coin_ledger WHERE kind = 'DAILY_CHALLENGE_REWARD') THEN
        RAISE EXCEPTION 'coin_ledger has DAILY_CHALLENGE_REWARD rows; remove them deliberately before rolling back';
    END IF;
END $$;

DROP TABLE IF EXISTS daily_challenge_runs;
DELETE FROM session_answer_lookups WHERE session_id IN (SELECT id FROM study_sessions WHERE kind = 'DAILY');
DELETE FROM session_answers WHERE session_id IN (SELECT id FROM study_sessions WHERE kind = 'DAILY');
DELETE FROM study_session_questions WHERE session_id IN (SELECT id FROM study_sessions WHERE kind = 'DAILY');
DELETE FROM study_sessions WHERE kind = 'DAILY';

ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_scope;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_scope CHECK (
    (kind = 'EXTREME' AND subject_id IS NOT NULL AND milestone_id IS NULL
        AND started_at IS NOT NULL AND step_no IS NULL)
    OR (kind = 'STEP' AND milestone_id IS NOT NULL AND subject_id IS NULL
        AND started_at IS NULL AND step_no IS NOT NULL)
    OR (kind = 'MILESTONE' AND milestone_id IS NOT NULL AND subject_id IS NULL
        AND started_at IS NULL AND step_no IS NULL)
);
ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_kind_check;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_kind_check
    CHECK (kind IN ('STEP', 'MILESTONE', 'EXTREME'));

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

COMMIT;
