-- Question bank hardening and per-learner question history.
--   Q1  Stricter content checks: no duplicate cards/pairs/options, distractors never equal a correct
--       token, multiple-choice questions always have exactly four options.
--   Q2  Question versions: an edited question points back to the one it replaces, and every version
--       of the same question shares lineage_id, so learner history survives edits.
--   Q3  v_question_bank: one place that resolves subject/chapter/milestone, availability and options.
--   A   user_question_stats: one row per learner and question lineage, written by every mode.
--   B   session_answers.answered_at.
--   C   Arena matches carry their own round count and starting HP (still 10 and 100 by default).
-- The tower roadmap tables (milestones, milestone_progress, memory) are not changed.
-- Safe to run more than once. Rollback: 006_question_bank_and_stats_rollback.sql
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

-- ---------------------------------------------------------------- Q1
CREATE OR REPLACE FUNCTION valid_distinct_texts(items jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT
SET search_path = pg_catalog, app_v1
AS $$
    SELECT jsonb_typeof(items) = 'array'
       AND (SELECT count(DISTINCT lower(btrim(value))) FROM jsonb_array_elements_text(items) AS item(value))
           = jsonb_array_length(items)
$$;

CREATE OR REPLACE FUNCTION valid_question_payload(question_type text, payload jsonb)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE
SET search_path = pg_catalog, app_v1
AS $$
DECLARE
    template text;
BEGIN
    IF question_type = 'MULTIPLE_CHOICE' THEN
        RETURN payload IS NULL;
    END IF;
    IF payload IS NULL OR jsonb_typeof(payload) <> 'object' THEN
        RETURN false;
    END IF;

    CASE question_type
        WHEN 'MATCHING' THEN
            RETURN COALESCE(payload - 'pairs' = '{}'::jsonb
                            AND app_v1.valid_matching_pairs(payload -> 'pairs')
                            AND app_v1.valid_distinct_texts(jsonb_path_query_array(payload, '$.pairs[*].left'))
                            AND app_v1.valid_distinct_texts(jsonb_path_query_array(payload, '$.pairs[*].right')),
                            false);
        WHEN 'FILL_BLANK' THEN
            template := payload ->> 'sentence_template';
            RETURN COALESCE(
                payload - ARRAY['sentence_template', 'options', 'blank_answer'] = '{}'::jsonb
                AND jsonb_typeof(payload -> 'sentence_template') = 'string'
                AND char_length(template) - char_length(replace(template, '{blank}', '')) = 7
                AND app_v1.valid_text_array(payload -> 'options', 1)
                AND app_v1.valid_distinct_texts(payload -> 'options')
                AND jsonb_typeof(payload -> 'blank_answer') = 'string'
                AND btrim(payload ->> 'blank_answer') <> ''
                AND (payload -> 'options') @> jsonb_build_array(payload -> 'blank_answer'),
                false
            );
        WHEN 'ORDERING' THEN
            RETURN COALESCE(
                payload - ARRAY['prompt', 'correct_order', 'distractors'] = '{}'::jsonb
                AND jsonb_typeof(payload -> 'prompt') = 'string'
                AND btrim(payload ->> 'prompt') <> ''
                AND app_v1.valid_text_array(payload -> 'correct_order', 1)
                AND app_v1.valid_text_array(payload -> 'distractors', 0)
                -- Every card, correct or distractor, is distinct, so grading is never ambiguous.
                AND app_v1.valid_distinct_texts((payload -> 'correct_order') || (payload -> 'distractors')),
                false
            );
        ELSE
            RETURN false;
    END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION check_mcq_correct_option(question_to_check uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, app_v1
AS $$
BEGIN
    PERFORM 1
    FROM questions
    WHERE id = question_to_check AND type = 'MULTIPLE_CHOICE'
    FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    IF (SELECT count(*) FROM question_options WHERE question_id = question_to_check AND is_correct) <> 1 THEN
        RAISE check_violation USING
            CONSTRAINT = 'questions_one_correct_option',
            MESSAGE = 'Multiple-choice question must have exactly one correct option';
    END IF;
    IF (SELECT count(*) FROM question_options WHERE question_id = question_to_check) <> 4
       OR (SELECT count(DISTINCT lower(btrim(text))) FROM question_options WHERE question_id = question_to_check) <> 4 THEN
        RAISE check_violation USING
            CONSTRAINT = 'questions_one_correct_option',
            MESSAGE = 'Multiple-choice question must have four distinct options';
    END IF;
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM app_v1.questions WHERE NOT COALESCE(app_v1.valid_question_payload(type, payload), false)) THEN
        RAISE EXCEPTION 'Existing questions fail the stricter payload checks; fix them before migrating.';
    END IF;
    IF EXISTS (
        SELECT 1 FROM app_v1.questions q WHERE q.type = 'MULTIPLE_CHOICE'
          AND (SELECT count(DISTINCT lower(btrim(o.text))) FROM app_v1.question_options o WHERE o.question_id = q.id) <> 4
    ) THEN
        RAISE EXCEPTION 'Existing multiple-choice questions lack four distinct options.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------- Q2
ALTER TABLE questions ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE questions ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS replaces_question_id uuid REFERENCES questions (id) ON DELETE RESTRICT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS lineage_id uuid;
UPDATE questions SET lineage_id = id WHERE lineage_id IS NULL;
ALTER TABLE questions ALTER COLUMN lineage_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS questions_lineage_idx ON questions (lineage_id);
CREATE INDEX IF NOT EXISTS questions_type_pool_idx ON questions (milestone_id, status, type);

CREATE OR REPLACE FUNCTION set_question_lineage()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app_v1
AS $$
BEGIN
    IF NEW.replaces_question_id IS NOT NULL THEN
        NEW.lineage_id := (SELECT lineage_id FROM app_v1.questions WHERE id = NEW.replaces_question_id);
    END IF;
    NEW.lineage_id := COALESCE(NEW.lineage_id, NEW.id);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS questions_set_lineage ON questions;
CREATE TRIGGER questions_set_lineage BEFORE INSERT ON questions
    FOR EACH ROW EXECUTE FUNCTION set_question_lineage();

-- ---------------------------------------------------------------- B
ALTER TABLE session_answers ADD COLUMN IF NOT EXISTS answered_at timestamptz;
ALTER TABLE session_answers ALTER COLUMN answered_at SET DEFAULT clock_timestamp();

-- ---------------------------------------------------------------- C
ALTER TABLE matches ADD COLUMN IF NOT EXISTS round_count smallint NOT NULL DEFAULT 10;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS initial_hp integer NOT NULL DEFAULT 100;
ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_round_count_valid;
ALTER TABLE matches ADD CONSTRAINT matches_round_count_valid CHECK (round_count BETWEEN 1 AND 30 AND initial_hp > 0);
ALTER TABLE match_rounds DROP CONSTRAINT IF EXISTS match_rounds_number_valid;
ALTER TABLE match_rounds ADD CONSTRAINT match_rounds_number_valid CHECK (round_no BETWEEN 1 AND 30);

CREATE OR REPLACE VIEW v_match_player_stats AS
WITH answer_stats AS (
    SELECT
        a.match_id, a.slot,
        count(*) AS answer_count,
        count(*) FILTER (WHERE a.is_correct) AS correct_count,
        sum(a.damage) AS total_damage,
        sum(a.response_seconds) AS total_response_seconds
    FROM match_answers AS a
    GROUP BY a.match_id, a.slot
)
SELECT
    m.id AS match_id,
    m.subject_id,
    m.season_no,
    p.slot,
    p.user_id,
    p.result,
    p.xp_awarded,
    p.rating_delta,
    coalesce(l.delta, 0) AS coins_awarded,
    m.initial_hp AS max_hp,
    CASE
        WHEN m.finish_reason = 'FORFEIT' AND p.result = 'LOSE' THEN 0
        ELSE greatest(0, m.initial_hp - coalesce(opponent.total_damage, 0))::int
    END AS hp,
    coalesce(a.answer_count, 0) AS answer_count,
    coalesce(a.correct_count, 0) AS correct_count,
    coalesce(a.total_damage, 0) AS total_damage,
    a.total_response_seconds
FROM match_players AS p
JOIN matches AS m ON m.id = p.match_id
LEFT JOIN answer_stats AS a ON a.match_id = p.match_id AND a.slot = p.slot
LEFT JOIN answer_stats AS opponent ON opponent.match_id = p.match_id AND opponent.slot = 3 - p.slot
LEFT JOIN coin_ledger AS l ON l.kind = 'MATCH_REWARD' AND l.match_id = p.match_id AND l.user_id = p.user_id;

-- ---------------------------------------------------------------- Q3
CREATE OR REPLACE VIEW v_question_bank AS
SELECT
    q.id,
    q.lineage_id,
    s.id AS subject_id,
    c.id AS chapter_id,
    m.id AS milestone_id,
    q.type,
    q.bloom_level,
    q.difficulty,
    q.step_no,
    q.stem,
    q.explanation,
    q.payload,
    COALESCE((
        SELECT jsonb_agg(jsonb_build_object('position', o.position, 'text', o.text, 'is_correct', o.is_correct)
                         ORDER BY o.position)
        FROM question_options AS o WHERE o.question_id = q.id
    ), '[]'::jsonb) AS options,
    (s.status = 'ACTIVE' AND c.status = 'ACTIVE' AND m.status = 'ACTIVE' AND q.status = 'ACTIVE') AS is_active
FROM questions AS q
JOIN milestones AS m ON m.id = q.milestone_id
JOIN chapters AS c ON c.id = m.chapter_id
JOIN subjects AS s ON s.id = c.subject_id;

-- ---------------------------------------------------------------- A
CREATE TABLE IF NOT EXISTS user_question_stats (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    lineage_id uuid NOT NULL,
    last_question_id uuid NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
    attempts integer NOT NULL CHECK (attempts >= 1),
    correct integer NOT NULL CHECK (correct BETWEEN 0 AND attempts),
    streak integer NOT NULL CHECK (streak BETWEEN 0 AND correct),
    first_seen_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL,
    last_correct_at timestamptz,
    last_wrong_at timestamptz,
    PRIMARY KEY (user_id, lineage_id)
);
CREATE INDEX IF NOT EXISTS user_question_stats_review_idx ON user_question_stats (user_id, last_seen_at);

-- Backfill from what is already recorded: study + Extreme answers and human arena turns.
WITH events AS (
    SELECT s.user_id, q.lineage_id, q.id AS question_id, a.is_correct,
        COALESCE(a.answered_at, s.finished_at, s.started_at, CURRENT_TIMESTAMP) AS at, a.attempt_no AS seq
    FROM session_answers AS a
    JOIN study_session_questions AS i ON i.session_id = a.session_id AND i.position = a.question_position
    JOIN study_sessions AS s ON s.id = a.session_id
    JOIN questions AS q ON q.id = i.question_id
    UNION ALL
    SELECT p.user_id, q.lineage_id, q.id, a.is_correct, a.answered_at, a.round_no
    FROM match_answers AS a
    JOIN match_players AS p ON p.match_id = a.match_id AND p.slot = a.slot
    JOIN users AS u ON u.id = p.user_id AND u.role <> 'SYSTEM'
    JOIN match_rounds AS r ON r.match_id = a.match_id AND r.round_no = a.round_no
    JOIN questions AS q ON q.id = r.question_id
), ordered AS (
    SELECT *, bool_or(NOT is_correct) OVER (
        PARTITION BY user_id, lineage_id ORDER BY at DESC, seq DESC ROWS UNBOUNDED PRECEDING
    ) AS wrong_since
    FROM events
)
INSERT INTO user_question_stats (user_id, lineage_id, last_question_id, attempts, correct, streak,
    first_seen_at, last_seen_at, last_correct_at, last_wrong_at)
SELECT user_id, lineage_id, (array_agg(question_id ORDER BY at DESC, seq DESC))[1],
    count(*), count(*) FILTER (WHERE is_correct), count(*) FILTER (WHERE is_correct AND NOT wrong_since),
    min(at), max(at), max(at) FILTER (WHERE is_correct), max(at) FILTER (WHERE NOT is_correct)
FROM ordered
GROUP BY user_id, lineage_id
ON CONFLICT (user_id, lineage_id) DO NOTHING;

-- ---------------------------------------------------------------- grants
REVOKE ALL ON FUNCTION valid_distinct_texts(jsonb), set_question_lineage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION valid_distinct_texts(jsonb), set_question_lineage() TO thaptrithuc_v1_runtime;
GRANT SELECT ON v_question_bank, v_match_player_stats, user_question_stats TO thaptrithuc_v1_runtime;
GRANT INSERT ON user_question_stats TO thaptrithuc_v1_runtime;
GRANT UPDATE (last_question_id, attempts, correct, streak, last_seen_at, last_correct_at, last_wrong_at)
    ON user_question_stats TO thaptrithuc_v1_runtime;

COMMIT;
