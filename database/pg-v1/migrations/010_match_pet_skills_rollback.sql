-- Rollback of 010_match_pet_skills.sql (drops the record of which rounds used a pet skill).
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
DROP TABLE IF EXISTS match_pet_skills;
COMMIT;
