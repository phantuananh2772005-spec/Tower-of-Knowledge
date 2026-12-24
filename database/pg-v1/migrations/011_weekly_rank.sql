-- Weekly rank, without a new table: weekly_xp_usage already has one row per learner and week.
--   xp         (existing) EXP from repeatable modes, counted against the weekly limit
--   rank_xp    all EXP that counts for the weekly rank, from Monday 00:00 Vietnam time
--   reached_at when rank_xp got its current value: on a tie, whoever got there first is ahead
--   final_rank stored once when the week is closed and its top three are paid (coin_ledger has the
--              payment); a closed result must not move when an account is disabled later
--   seen_rank, seen_at  the rank the learner last saw, to tell them someone passed them and to show
--              last week's summary once
-- Current ranks, gaps and rewards are worked out from these columns, never stored.
-- Existing rows keep rank_xp = 0, so the first ranked week starts from zero. Safe to run more than once.
-- Rollback: 011_weekly_rank_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD', 'MEMORY_GAME_REWARD', 'WORLD_BOSS_REWARD', 'WEEKLY_RANK_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

ALTER TABLE weekly_xp_usage
    ADD COLUMN IF NOT EXISTS rank_xp integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS reached_at timestamptz,
    ADD COLUMN IF NOT EXISTS final_rank integer,
    ADD COLUMN IF NOT EXISTS seen_rank integer,
    ADD COLUMN IF NOT EXISTS seen_at timestamptz;

ALTER TABLE weekly_xp_usage DROP CONSTRAINT IF EXISTS weekly_xp_usage_rank;
ALTER TABLE weekly_xp_usage ADD CONSTRAINT weekly_xp_usage_rank CHECK (
    rank_xp >= 0 AND (rank_xp > 0) = (reached_at IS NOT NULL)
    AND (final_rank IS NULL OR (final_rank >= 1 AND rank_xp > 0))
    AND (seen_rank IS NULL OR seen_rank >= 1)
    AND (seen_rank IS NULL) = (seen_at IS NULL)
);
CREATE INDEX IF NOT EXISTS weekly_xp_usage_rank_idx ON weekly_xp_usage (week_start, rank_xp DESC, reached_at);
CREATE UNIQUE INDEX IF NOT EXISTS weekly_xp_usage_final_rank_key ON weekly_xp_usage (week_start, final_rank)
    WHERE final_rank IS NOT NULL;

GRANT UPDATE (rank_xp, reached_at, final_rank, seen_rank, seen_at) ON weekly_xp_usage TO thaptrithuc_v1_runtime;

COMMIT;
