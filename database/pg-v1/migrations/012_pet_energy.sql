-- Pet energy: each owned pet has an energy bar 0..100, stored as the level at energy_at.
-- The current level is computed by the app (5 points per hour, capped at 100), so nothing runs in
-- the background. Using the pet skill in a match costs energy; feeding and stroking restore it.
-- Existing pets start full. Safe to run more than once.
-- Rollback: 012_pet_energy_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

ALTER TABLE user_pets
    ADD COLUMN IF NOT EXISTS energy smallint NOT NULL DEFAULT 100,
    ADD COLUMN IF NOT EXISTS energy_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE user_pets DROP CONSTRAINT IF EXISTS user_pets_energy_range;
ALTER TABLE user_pets ADD CONSTRAINT user_pets_energy_range CHECK (energy BETWEEN 0 AND 100);

GRANT UPDATE (energy, energy_at) ON user_pets TO thaptrithuc_v1_runtime;

COMMIT;
