-- Undo 004 when nobody owns or wears the new items yet.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM user_accessories AS ua JOIN accessories AS a ON a.id = ua.accessory_id
             WHERE (a.slot = 'HEAD' AND a.pet_id IS NULL) OR a.unlock_source <> 'SHOP') THEN
    RAISE EXCEPTION 'Users own cosmetics from 004. Keep this additive migration.';
  END IF;
END
$guard$;
DELETE FROM accessories WHERE (slot = 'HEAD' AND pet_id IS NULL) OR unlock_source <> 'SHOP' OR id IN ('aura_bubbles');
ALTER TABLE user_accessories DROP CONSTRAINT IF EXISTS user_accessories_acquired_via_check;
ALTER TABLE user_accessories DROP COLUMN IF EXISTS acquired_via, DROP COLUMN IF EXISTS acquired_at;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_event_window_check;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_unlock_ref_check;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_unlock_source_check;
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_scope;
ALTER TABLE accessories ADD CONSTRAINT accessories_slot_scope CHECK ((slot = 'HEAD') = (pet_id IS NOT NULL));
ALTER TABLE accessories DROP COLUMN IF EXISTS event_ends_at, DROP COLUMN IF EXISTS event_starts_at,
    DROP COLUMN IF EXISTS unlock_ref, DROP COLUMN IF EXISTS unlock_source, DROP COLUMN IF EXISTS set_id, DROP COLUMN IF EXISTS icon;
DROP TABLE IF EXISTS accessory_sets;
COMMIT;
