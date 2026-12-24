-- Schema reform, step 2 of 2: run only after the app that no longer uses these columns is live.
-- It records each learner's EXP from before the ledger as one opening row, then drops what is unused,
-- derivable or replaced in 012. Safe to run more than once. Undo: restore the backup taken before it.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
SET LOCAL lock_timeout = '15s';

-- users.xp and xp_ledger must not move between reading and writing.
LOCK TABLE users, xp_ledger IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO xp_ledger (user_id, kind, amount)
SELECT u.id, 'OPENING_BALANCE', u.xp - coalesce(l.total, 0)
FROM users AS u LEFT JOIN (SELECT user_id, sum(amount)::int AS total FROM xp_ledger GROUP BY user_id) AS l ON l.user_id = u.id
WHERE u.xp > coalesce(l.total, 0)
ON CONFLICT (user_id) WHERE kind = 'OPENING_BALANCE' DO NOTHING;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM users AS u WHERE u.xp <> (SELECT coalesce(sum(amount), 0) FROM xp_ledger WHERE user_id = u.id)) THEN
        RAISE EXCEPTION 'users.xp and xp_ledger disagree; nothing was removed.';
    END IF;
END $$;

-- Pet care written by the old app between 012 and the deploy still has its pet in the note only.
ALTER TABLE coin_ledger DISABLE TRIGGER coin_ledger_append_only;
UPDATE coin_ledger AS l SET pet_id = p.id FROM pets AS p
WHERE l.pet_id IS NULL AND l.kind IN ('PET_FEED', 'PET_STROKE')
  AND l.note IN ('Cho Pet ăn · ' || p.id, 'Vuốt ve Pet · ' || p.id);
ALTER TABLE coin_ledger ENABLE TRIGGER coin_ledger_append_only;
-- Pet care now always names its pet. NOT VALID: the first few rows never said which pet it was, and
-- they stay as they are; every new row is checked.
ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_care_names_pet;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_care_names_pet
    CHECK (pet_id IS NOT NULL OR kind NOT IN ('PET_FEED', 'PET_STROKE')) NOT VALID;

ALTER TABLE milestone_progress DROP COLUMN IF EXISTS memory;
DROP FUNCTION IF EXISTS valid_study_memory(jsonb);
ALTER TABLE user_question_stats DROP COLUMN IF EXISTS last_question_id, DROP COLUMN IF EXISTS first_seen_at;
ALTER TABLE users DROP COLUMN IF EXISTS equipped_accessory_id;
ALTER TABLE world_bosses DROP COLUMN IF EXISTS ends_at, DROP COLUMN IF EXISTS art;
ALTER TABLE accessories DROP COLUMN IF EXISTS event_starts_at, DROP COLUMN IF EXISTS event_ends_at;
-- Every theme is sold in the Shop.
ALTER TABLE ui_themes DROP COLUMN IF EXISTS unlock_source, DROP COLUMN IF EXISTS event_starts_at, DROP COLUMN IF EXISTS event_ends_at;
ALTER TABLE user_ui_themes DROP COLUMN IF EXISTS acquired_via;

COMMIT;
