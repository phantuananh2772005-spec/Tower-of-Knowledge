-- Seasonal world boss: every learner's correct answers in their own (enrolled) subjects, from the
-- tower roadmap and the daily challenge, damage one shared boss. When it falls, everyone who hit it
-- is rewarded and a stronger boss of the same season appears. Damage per learner and day is capped.
-- The tower roadmap tables are not changed. Safe to run more than once.
-- Rollback: 009_world_boss_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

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

CREATE TABLE IF NOT EXISTS world_bosses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    season_no integer NOT NULL CHECK (season_no >= 1),
    tier smallint NOT NULL CHECK (tier >= 1),
    name text NOT NULL CHECK (btrim(name) <> ''),
    art text NOT NULL CHECK (btrim(art) <> ''),
    max_hp integer NOT NULL CHECK (max_hp > 0),
    started_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > started_at),
    defeated_at timestamptz CHECK (defeated_at IS NULL OR defeated_at >= started_at),
    UNIQUE (season_no, tier)
);
-- One boss at a time per season.
CREATE UNIQUE INDEX IF NOT EXISTS world_bosses_one_alive ON world_bosses (season_no) WHERE defeated_at IS NULL;

CREATE TABLE IF NOT EXISTS world_boss_hits (
    boss_id uuid NOT NULL REFERENCES world_bosses (id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    damage integer NOT NULL CHECK (damage >= 0),
    hits integer NOT NULL CHECK (hits >= 0),
    last_hit_at timestamptz NOT NULL,
    coins_awarded integer CHECK (coins_awarded >= 0),
    xp_awarded integer CHECK (xp_awarded >= 0),
    rewarded_at timestamptz,
    PRIMARY KEY (boss_id, user_id),
    CONSTRAINT world_boss_hits_reward CHECK ((rewarded_at IS NULL) = (coins_awarded IS NULL))
);
CREATE INDEX IF NOT EXISTS world_boss_hits_unrewarded_idx ON world_boss_hits (boss_id) WHERE rewarded_at IS NULL;

CREATE TABLE IF NOT EXISTS world_boss_daily_damage (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    day date NOT NULL,
    damage integer NOT NULL CHECK (damage >= 0),
    PRIMARY KEY (user_id, day)
);

GRANT SELECT, INSERT ON world_bosses, world_boss_hits, world_boss_daily_damage TO thaptrithuc_v1_runtime;
GRANT UPDATE (defeated_at) ON world_bosses TO thaptrithuc_v1_runtime;
GRANT UPDATE (damage, hits, last_hit_at, coins_awarded, xp_awarded, rewarded_at) ON world_boss_hits TO thaptrithuc_v1_runtime;
GRANT UPDATE (damage) ON world_boss_daily_damage TO thaptrithuc_v1_runtime;

COMMIT;
