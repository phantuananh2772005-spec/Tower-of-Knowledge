-- 010: kỹ năng linh thú trong trận. Mỗi trận dùng một lần, ở hiệp chưa trả lời; gợi ý được lưu lại để
-- nối lại mạng vẫn thấy như cũ. Hiệp có dùng kỹ năng không được thưởng trả lời nhanh.
-- Chạy lại nhiều lần không sao. Hoàn tác: 010_match_pet_skills_rollback.sql

BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

CREATE TABLE IF NOT EXISTS match_pet_skills (
    match_id uuid NOT NULL,
    slot smallint NOT NULL,
    round_no smallint NOT NULL,
    pet_id text NOT NULL REFERENCES pets (id) ON DELETE RESTRICT,
    skill text NOT NULL CHECK (skill IN ('ELIMINATE', 'FILTER_WORDS', 'REVEAL_PAIR', 'REVEAL_FIRST')),
    hint jsonb NOT NULL CHECK (jsonb_typeof(hint) = 'object'),
    used_at timestamptz NOT NULL,
    PRIMARY KEY (match_id, slot),
    FOREIGN KEY (match_id, slot) REFERENCES match_players (match_id, slot) ON DELETE CASCADE,
    FOREIGN KEY (match_id, round_no) REFERENCES match_rounds (match_id, round_no) ON DELETE CASCADE
);

GRANT SELECT, INSERT ON match_pet_skills TO thaptrithuc_v1_runtime;

COMMIT;
