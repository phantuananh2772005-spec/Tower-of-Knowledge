-- Undo 005 when nobody owns a UI theme yet (bought themes cost Xu, so keep them otherwise).
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;
DO $guard$
BEGIN
  IF to_regclass('user_ui_themes') IS NOT NULL AND EXISTS (SELECT 1 FROM user_ui_themes) THEN
    RAISE EXCEPTION 'Users own UI themes from 005. Keep this additive migration.';
  END IF;
END
$guard$;
DROP TABLE IF EXISTS user_ui_themes;
DROP TABLE IF EXISTS ui_themes;
COMMIT;
