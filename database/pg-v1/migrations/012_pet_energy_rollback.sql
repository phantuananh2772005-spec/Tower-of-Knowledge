-- Rollback of 012_pet_energy.sql (drops the stored pet energy).
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
REVOKE UPDATE (energy, energy_at) ON user_pets FROM thaptrithuc_v1_runtime;
ALTER TABLE user_pets DROP CONSTRAINT IF EXISTS user_pets_energy_range;
ALTER TABLE user_pets DROP COLUMN IF EXISTS energy_at, DROP COLUMN IF EXISTS energy;
COMMIT;
