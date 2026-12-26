-- Cài cơ sở dữ liệu trên máy cá nhân bằng một lệnh: tạo bảng, nạp dữ liệu danh mục, chạy các bản cập nhật
-- theo thứ tự, rồi tạo tài khoản kết nối của ứng dụng. Chạy trên cơ sở dữ liệu thaptrithuc_v1 còn trống:
--   psql -X -q -h 127.0.0.1 -U postgres -d thaptrithuc_v1 -f database/pg-v1/cai-dat.sql
\set ON_ERROR_STOP on
\encoding UTF8
SET client_min_messages = warning;

\ir 001_schema.sql
\ir seed_reference.sql
-- Bản 002 đã có sẵn trong 001.
\ir migrations/003_pet_accessories.sql
\ir migrations/004_cosmetics_progression.sql
\ir migrations/005_ui_themes.sql
\ir migrations/006_question_bank_and_stats.sql
\ir migrations/007_daily_challenge.sql
\ir migrations/008_memory_cards.sql
\ir migrations/009_world_boss.sql
\ir migrations/010_match_pet_skills.sql
\ir migrations/011_weekly_rank.sql
\ir migrations/012_schema_reform.sql
\ir migrations/013_schema_reform_cleanup.sql

-- Tài khoản ứng dụng: chỉ đọc và ghi dữ liệu, không sửa được cấu trúc bảng.
-- Mật khẩu này chỉ dùng trên máy cá nhân; đổi ở đây thì đổi cả trong .env.local.
SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'thaptrithuc_v1_app') AS tao_tai_khoan \gset
\if :tao_tai_khoan
CREATE ROLE thaptrithuc_v1_app LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT thaptrithuc_v1_runtime TO thaptrithuc_v1_app;
ALTER ROLE thaptrithuc_v1_app PASSWORD 'thaptrithuc2026';
\endif
ALTER ROLE thaptrithuc_v1_app IN DATABASE thaptrithuc_v1 SET search_path TO app_v1, pg_catalog;

\echo DA CAI XONG CO SO DU LIEU
