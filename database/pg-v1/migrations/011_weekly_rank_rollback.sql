-- Rollback of 011_weekly_rank.sql. Refuses if weekly rewards were already paid.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM coin_ledger WHERE kind = 'WEEKLY_RANK_REWARD') THEN
        RAISE EXCEPTION 'coin_ledger has WEEKLY_RANK_REWARD rows; remove them deliberately before rolling back';
    END IF;
END $$;
DROP INDEX IF EXISTS weekly_xp_usage_final_rank_key;
DROP INDEX IF EXISTS weekly_xp_usage_rank_idx;
ALTER TABLE weekly_xp_usage
    DROP CONSTRAINT IF EXISTS weekly_xp_usage_rank,
    DROP COLUMN IF EXISTS rank_xp, DROP COLUMN IF EXISTS reached_at, DROP COLUMN IF EXISTS final_rank,
    DROP COLUMN IF EXISTS seen_rank, DROP COLUMN IF EXISTS seen_at;
ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD', 'MEMORY_GAME_REWARD', 'WORLD_BOSS_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

COMMIT;
