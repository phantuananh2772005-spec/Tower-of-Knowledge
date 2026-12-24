-- Schema reform, step 1 of 2: everything here only adds or relaxes, so the version of the app that is
-- running keeps working. 013_schema_reform_cleanup.sql removes the old columns once the new app is live.
--   xp_ledger            every EXP award with its time and source; users.xp is its total
--   events               start and end of an event, stored once instead of on each of its accessories
--   coin_ledger          pet_id, study_session_id and actor_id replace ids hidden in the note text
--   user_question_stats  review_weight replaces the JSON list in milestone_progress.memory, and follows
--                        the question's lineage, so editing a question no longer forgets who missed it
--   study_sessions       every new session records when it started
-- Safe to run more than once. Rollback: 012_schema_reform_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

-- ---------------------------------------------------------------- EXP ledger
CREATE TABLE IF NOT EXISTS xp_ledger (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    kind text NOT NULL,
    amount integer NOT NULL CHECK (amount > 0),
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    study_session_id uuid REFERENCES study_sessions (id) ON DELETE RESTRICT,
    CONSTRAINT xp_ledger_kind_check CHECK (kind IN ('OPENING_BALANCE', 'MILESTONE_REWARD', 'MATCH_REWARD',
        'EXTREME_REWARD', 'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'DAILY_CHALLENGE_REWARD',
        'MEMORY_GAME_REWARD', 'WORLD_BOSS_REWARD')),
    -- A theory milestone has no session, so MILESTONE_REWARD may come without one.
    CONSTRAINT xp_ledger_session_matches_kind CHECK (
        CASE WHEN kind IN ('EXTREME_REWARD', 'DAILY_CHALLENGE_REWARD') THEN study_session_id IS NOT NULL
             ELSE study_session_id IS NULL OR kind = 'MILESTONE_REWARD' END)
);
CREATE INDEX IF NOT EXISTS xp_ledger_user_time_idx ON xp_ledger (user_id, occurred_at);
CREATE UNIQUE INDEX IF NOT EXISTS xp_ledger_one_per_session ON xp_ledger (study_session_id)
    WHERE study_session_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS xp_ledger_one_opening ON xp_ledger (user_id) WHERE kind = 'OPENING_BALANCE';

CREATE OR REPLACE FUNCTION prevent_xp_ledger_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app_v1
AS $$
BEGIN
    RAISE EXCEPTION 'xp_ledger is append-only';
END;
$$;
DROP TRIGGER IF EXISTS xp_ledger_append_only ON xp_ledger;
CREATE TRIGGER xp_ledger_append_only BEFORE UPDATE OR DELETE ON xp_ledger
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_xp_ledger_changes();

-- ---------------------------------------------------------------- events
CREATE TABLE IF NOT EXISTS events (
    code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]{1,40}$'),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    CONSTRAINT events_window_check CHECK (ends_at > starts_at)
);
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'app_v1' AND table_name = 'accessories' AND column_name = 'event_starts_at') THEN
        IF EXISTS (SELECT 1 FROM accessories WHERE unlock_source = 'EVENT'
                   GROUP BY unlock_ref HAVING count(DISTINCT (event_starts_at, event_ends_at)) > 1) THEN
            RAISE EXCEPTION 'Accessories of one event have different dates; settle them before migrating.';
        END IF;
        INSERT INTO events (code, starts_at, ends_at)
        SELECT DISTINCT unlock_ref, event_starts_at, event_ends_at FROM accessories WHERE unlock_source = 'EVENT'
        ON CONFLICT (code) DO NOTHING;
    END IF;
END $$;
-- unlock_ref holds an achievement, a level, a season rank or an event, depending on unlock_source.
-- The generated column gives the event case a real foreign key.
ALTER TABLE accessories ADD COLUMN IF NOT EXISTS event_code text
    GENERATED ALWAYS AS (CASE WHEN unlock_source = 'EVENT' THEN unlock_ref END) STORED
    REFERENCES events (code) ON DELETE RESTRICT;

-- ---------------------------------------------------------------- coin ledger sources
ALTER TABLE coin_ledger
    ADD COLUMN IF NOT EXISTS pet_id text REFERENCES pets (id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS study_session_id uuid REFERENCES study_sessions (id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS actor_id uuid REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_amount_matches_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_amount_matches_kind CHECK (
    CASE
    WHEN kind IN ('STREAK_REWARD', 'MILESTONE_REWARD', 'MATCH_REWARD', 'EXTREME_REWARD',
        'DAILY_QUEST_REWARD', 'ONBOARDING_REWARD', 'SEASON_REWARD', 'TOUR_REWARD',
        'DAILY_CHALLENGE_REWARD', 'MEMORY_GAME_REWARD', 'WORLD_BOSS_REWARD', 'WEEKLY_RANK_REWARD') THEN delta > 0
    WHEN kind IN ('PET_PURCHASE', 'ACCESSORY_PURCHASE', 'THEME_PURCHASE', 'PET_FEED') THEN delta < 0
    WHEN kind = 'PET_STROKE' THEN delta = 0
    WHEN kind = 'ADMIN_ADJUSTMENT' THEN delta <> 0
    ELSE false END);

-- Move what the notes already say into the new columns. Amounts and balances are not touched.
ALTER TABLE coin_ledger DISABLE TRIGGER coin_ledger_append_only;
UPDATE coin_ledger AS l SET pet_id = p.id FROM pets AS p
WHERE l.pet_id IS NULL AND (
    (l.kind = 'PET_FEED' AND l.note = 'Cho Pet ăn · ' || p.id)
    OR (l.kind = 'PET_STROKE' AND l.note = 'Vuốt ve Pet · ' || p.id)
    OR (l.kind = 'PET_PURCHASE' AND l.note = 'Mua linh thú: ' || p.name));
UPDATE coin_ledger AS l SET study_session_id = s.id FROM study_sessions AS s
WHERE l.kind = 'EXTREME_REWARD' AND l.study_session_id IS NULL
  AND s.kind = 'EXTREME' AND s.user_id = l.user_id AND s.finished_at = l.occurred_at;
UPDATE coin_ledger SET kind = 'THEME_PURCHASE'
WHERE kind = 'ACCESSORY_PURCHASE' AND note LIKE 'Mua chủ đề giao diện: %';
ALTER TABLE coin_ledger ENABLE TRIGGER coin_ledger_append_only;

ALTER TABLE coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_sources_match_kind;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_sources_match_kind CHECK (
    (pet_id IS NULL OR kind IN ('PET_PURCHASE', 'PET_FEED', 'PET_STROKE'))
    AND (study_session_id IS NULL OR kind = 'EXTREME_REWARD')
    AND (actor_id IS NULL OR kind = 'ADMIN_ADJUSTMENT'));

-- ---------------------------------------------------------------- review weight
ALTER TABLE user_question_stats ADD COLUMN IF NOT EXISTS review_weight numeric(4, 2) NOT NULL DEFAULT 1;
ALTER TABLE user_question_stats DROP CONSTRAINT IF EXISTS user_question_stats_review_weight_check;
ALTER TABLE user_question_stats ADD CONSTRAINT user_question_stats_review_weight_check
    CHECK (review_weight BETWEEN 0.1 AND 5);
ALTER TABLE user_question_stats ALTER COLUMN last_question_id DROP NOT NULL, ALTER COLUMN first_seen_at DROP NOT NULL;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'app_v1' AND table_name = 'milestone_progress' AND column_name = 'memory') THEN
        -- The same question can sit in several milestones' lists: the latest entry wins.
        UPDATE user_question_stats AS s SET review_weight = least(5, greatest(0.1, m.weight))
        FROM (
            SELECT DISTINCT ON (p.user_id, q.lineage_id) p.user_id, q.lineage_id, (e.state ->> 'trong_so')::numeric AS weight
            FROM milestone_progress AS p CROSS JOIN LATERAL jsonb_each(p.memory) AS e(question_id, state)
            JOIN questions AS q ON q.id = e.question_id::uuid
            WHERE jsonb_typeof(e.state -> 'trong_so') = 'number'
            ORDER BY p.user_id, q.lineage_id, (e.state ->> 'lan_lam_cuoi') DESC NULLS LAST
        ) AS m
        WHERE s.user_id = m.user_id AND s.lineage_id = m.lineage_id;
    END IF;
END $$;

-- A lineage is named after its first version, so both columns can point at a real question.
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_lineage_fkey;
ALTER TABLE questions ADD CONSTRAINT questions_lineage_fkey
    FOREIGN KEY (lineage_id) REFERENCES questions (id) ON DELETE RESTRICT;
ALTER TABLE user_question_stats DROP CONSTRAINT IF EXISTS user_question_stats_lineage_fkey;
ALTER TABLE user_question_stats ADD CONSTRAINT user_question_stats_lineage_fkey
    FOREIGN KEY (lineage_id) REFERENCES questions (id) ON DELETE RESTRICT;

-- ---------------------------------------------------------------- session start
-- Older tower sessions keep an unknown (NULL) start: it was never recorded.
ALTER TABLE study_sessions DROP CONSTRAINT IF EXISTS study_sessions_scope;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_scope CHECK (
    (kind = 'EXTREME' AND subject_id IS NOT NULL AND milestone_id IS NULL AND step_no IS NULL AND started_at IS NOT NULL)
    OR (kind = 'STEP' AND milestone_id IS NOT NULL AND subject_id IS NULL AND step_no IS NOT NULL)
    OR (kind = 'MILESTONE' AND milestone_id IS NOT NULL AND subject_id IS NULL AND step_no IS NULL)
    OR (kind = 'DAILY' AND milestone_id IS NULL AND subject_id IS NULL AND step_no IS NULL AND started_at IS NOT NULL));
ALTER TABLE study_sessions ALTER COLUMN started_at SET DEFAULT clock_timestamp();

-- ---------------------------------------------------------------- columns 013 removes
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'app_v1' AND table_name = 'world_bosses' AND column_name = 'ends_at') THEN
        ALTER TABLE world_bosses ALTER COLUMN ends_at DROP NOT NULL, ALTER COLUMN art DROP NOT NULL;
    END IF;
END $$;

-- ---------------------------------------------------------------- grants
REVOKE ALL ON FUNCTION prevent_xp_ledger_changes() FROM PUBLIC;
REVOKE ALL ON xp_ledger, events FROM PUBLIC;
GRANT EXECUTE ON FUNCTION prevent_xp_ledger_changes() TO thaptrithuc_v1_runtime;
GRANT SELECT ON xp_ledger, events TO thaptrithuc_v1_runtime;
GRANT INSERT (user_id, kind, amount, occurred_at, study_session_id) ON xp_ledger TO thaptrithuc_v1_runtime;
GRANT UPDATE (starts_at, ends_at) ON events TO thaptrithuc_v1_runtime;
GRANT INSERT (pet_id, study_session_id, actor_id) ON coin_ledger TO thaptrithuc_v1_runtime;
GRANT UPDATE (review_weight) ON user_question_stats TO thaptrithuc_v1_runtime;

COMMIT;
