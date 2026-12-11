-- Undo 006_question_bank_and_stats.sql. Arena matches longer than 10 rounds must be removed first.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

DROP TABLE IF EXISTS user_question_stats;
DROP VIEW IF EXISTS v_question_bank;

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
    v1_arena_initial_hp() AS max_hp,
    CASE
        WHEN m.finish_reason = 'FORFEIT' AND p.result = 'LOSE' THEN 0
        ELSE greatest(0, v1_arena_initial_hp() - coalesce(opponent.total_damage, 0))::int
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

ALTER TABLE match_rounds DROP CONSTRAINT IF EXISTS match_rounds_number_valid;
ALTER TABLE match_rounds ADD CONSTRAINT match_rounds_number_valid CHECK (round_no BETWEEN 1 AND 10);
ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_round_count_valid;
ALTER TABLE matches DROP COLUMN IF EXISTS initial_hp;
ALTER TABLE matches DROP COLUMN IF EXISTS round_count;

ALTER TABLE session_answers DROP COLUMN IF EXISTS answered_at;

DROP TRIGGER IF EXISTS questions_set_lineage ON questions;
DROP FUNCTION IF EXISTS set_question_lineage();
DROP INDEX IF EXISTS questions_type_pool_idx;
DROP INDEX IF EXISTS questions_lineage_idx;
ALTER TABLE questions DROP COLUMN IF EXISTS lineage_id;
ALTER TABLE questions DROP COLUMN IF EXISTS replaces_question_id;
ALTER TABLE questions DROP COLUMN IF EXISTS created_at;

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
END;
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
                            AND app_v1.valid_matching_pairs(payload -> 'pairs'), false);
        WHEN 'FILL_BLANK' THEN
            template := payload ->> 'sentence_template';
            RETURN COALESCE(
                payload - ARRAY['sentence_template', 'options', 'blank_answer'] = '{}'::jsonb
                AND jsonb_typeof(payload -> 'sentence_template') = 'string'
                AND char_length(template) - char_length(replace(template, '{blank}', '')) = 7
                AND app_v1.valid_text_array(payload -> 'options', 1)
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
                AND app_v1.valid_text_array(payload -> 'distractors', 0),
                false
            );
        ELSE
            RETURN false;
    END CASE;
END;
$$;

DROP FUNCTION IF EXISTS valid_distinct_texts(jsonb);

COMMIT;
