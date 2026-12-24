-- Rollback of 012_schema_reform.sql, for use before 013 has run (013 removes the old columns).
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'app_v1' AND table_name = 'milestone_progress' AND column_name = 'memory') THEN
        RAISE EXCEPTION '013 has already run; restore the backup taken before it instead.';
    END IF;
END $$;

UPDATE user_question_stats SET last_question_id = coalesce(last_question_id, lineage_id),
    first_seen_at = coalesce(first_seen_at, last_seen_at) WHERE last_question_id IS NULL OR first_seen_at IS NULL;
ALTER TABLE user_question_stats DROP CONSTRAINT IF EXISTS user_question_stats_lineage_fkey,
    DROP COLUMN IF EXISTS review_weight,
    ALTER COLUMN last_question_id SET NOT NULL, ALTER COLUMN first_seen_at SET NOT NULL;
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_lineage_fkey;

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_sources_match_kind,
    DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger DISABLE TRIGGER coin_ledger_append_only;
UPDATE coin_ledger SET kind = 'ACCESSORY_PURCHASE' WHERE kind = 'THEME_PURCHASE';
UPDATE coin_ledger SET note = CASE kind WHEN 'PET_FEED' THEN 'Cho Pet ăn · ' ELSE 'Vuốt ve Pet · ' END || pet_id
WHERE kind IN ('PET_FEED', 'PET_STROKE') AND pet_id IS NOT NULL;
ALTER TABLE coin_ledger ENABLE TRIGGER coin_ledger_append_only;
ALTER TABLE coin_ledger DROP COLUMN IF EXISTS pet_id, DROP COLUMN IF EXISTS study_session_id, DROP COLUMN IF EXISTS actor_id;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD', 'MEMORY_GAME_REWARD', 'WORLD_BOSS_REWARD', 'WEEKLY_RANK_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

ALTER TABLE study_sessions ALTER COLUMN started_at DROP DEFAULT;
UPDATE study_sessions SET started_at = NULL WHERE kind IN ('STEP', 'MILESTONE');
ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_scope;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_scope CHECK (
    (kind = 'EXTREME' AND subject_id IS NOT NULL AND milestone_id IS NULL AND started_at IS NOT NULL AND step_no IS NULL)
    OR (kind = 'STEP' AND milestone_id IS NOT NULL AND subject_id IS NULL AND started_at IS NULL AND step_no IS NOT NULL)
    OR (kind = 'MILESTONE' AND milestone_id IS NOT NULL AND subject_id IS NULL AND started_at IS NULL AND step_no IS NULL)
    OR (kind = 'DAILY' AND milestone_id IS NULL AND subject_id IS NULL AND started_at IS NOT NULL AND step_no IS NULL));

UPDATE world_bosses SET art = '🐉' WHERE art IS NULL;
UPDATE world_bosses SET ends_at = v1_first_season_start()
    + interval '1 second' * (season_no::bigint * v1_season_length_days() * 86400) WHERE ends_at IS NULL;
ALTER TABLE world_bosses ALTER COLUMN ends_at SET NOT NULL, ALTER COLUMN art SET NOT NULL;
ALTER TABLE accessories DROP COLUMN IF EXISTS event_code;
DROP TABLE IF EXISTS events, xp_ledger;
DROP FUNCTION IF EXISTS prevent_xp_ledger_changes();
COMMIT;
