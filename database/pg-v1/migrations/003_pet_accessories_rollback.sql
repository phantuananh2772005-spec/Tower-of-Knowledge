-- Undo 003. Keeps purchases (user_accessories) and the two shared items' rows if anyone owns them.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
DROP TABLE IF EXISTS user_pet_accessories;
DELETE FROM accessories AS a WHERE a.id IN ('aura_sparkle', 'aura_rainbow')
    AND NOT EXISTS (SELECT 1 FROM user_accessories AS ua WHERE ua.accessory_id = a.id);
DROP INDEX IF EXISTS accessories_id_slot_key;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_scope;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_check;
ALTER TABLE accessories DROP COLUMN IF EXISTS slot, DROP COLUMN IF EXISTS pet_id;
COMMIT;
