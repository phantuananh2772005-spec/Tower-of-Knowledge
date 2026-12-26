-- Rollback of 009_world_boss.sql. Refuses if boss rewards were already paid.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM coin_ledger WHERE kind = 'WORLD_BOSS_REWARD') THEN
        RAISE EXCEPTION 'coin_ledger has WORLD_BOSS_REWARD rows; remove them deliberately before rolling back';
    END IF;
END $$;
DROP TABLE IF EXISTS world_boss_daily_damage;
DROP TABLE IF EXISTS world_boss_hits;
DROP TABLE IF EXISTS world_bosses;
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

COMMIT;
