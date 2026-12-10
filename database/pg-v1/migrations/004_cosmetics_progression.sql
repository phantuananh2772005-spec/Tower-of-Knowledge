-- Cosmetics progression: themed sets, hats shared by every pet, and unlock sources other
-- than the shop (achievements, levels, season ranks, timed events). Safe to run more than once.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

CREATE TABLE IF NOT EXISTS accessory_sets (
    id text PRIMARY KEY CHECK (btrim(id) <> ''),
    name text NOT NULL CHECK (btrim(name) <> ''),
    description text NOT NULL DEFAULT '',
    icon text NOT NULL DEFAULT '✨',
    sort_order integer NOT NULL DEFAULT 0
);

ALTER TABLE accessories
    ADD COLUMN IF NOT EXISTS icon text,
    ADD COLUMN IF NOT EXISTS set_id text REFERENCES accessory_sets (id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS unlock_source text NOT NULL DEFAULT 'SHOP',
    ADD COLUMN IF NOT EXISTS unlock_ref text,
    ADD COLUMN IF NOT EXISTS event_starts_at timestamptz,
    ADD COLUMN IF NOT EXISTS event_ends_at timestamptz;

-- Hats may now be shared by every pet (pet_id NULL); auras are always shared.
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_scope;
ALTER TABLE accessories ADD CONSTRAINT accessories_slot_scope CHECK (slot = 'HEAD' OR pet_id IS NULL);
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_unlock_source_check;
ALTER TABLE accessories ADD CONSTRAINT accessories_unlock_source_check
    CHECK (unlock_source IN ('SHOP', 'ACHIEVEMENT', 'LEVEL', 'SEASON', 'EVENT'));
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_unlock_ref_check;
ALTER TABLE accessories ADD CONSTRAINT accessories_unlock_ref_check
    CHECK ((unlock_source = 'SHOP') = (unlock_ref IS NULL));
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_event_window_check;
ALTER TABLE accessories ADD CONSTRAINT accessories_event_window_check CHECK (
    (unlock_source = 'EVENT') = (event_starts_at IS NOT NULL)
    AND (event_starts_at IS NULL) = (event_ends_at IS NULL)
    AND (event_ends_at IS NULL OR event_ends_at > event_starts_at));


-- When and how an item reached the user, so the app can say "new".
ALTER TABLE user_accessories
    ADD COLUMN IF NOT EXISTS acquired_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS acquired_via text NOT NULL DEFAULT 'SHOP';
ALTER TABLE user_accessories DROP CONSTRAINT IF EXISTS user_accessories_acquired_via_check;
ALTER TABLE user_accessories ADD CONSTRAINT user_accessories_acquired_via_check
    CHECK (acquired_via IN ('SHOP', 'ACHIEVEMENT', 'LEVEL', 'SEASON', 'EVENT', 'ADMIN'));

INSERT INTO accessory_sets (id, name, description, icon, sort_order) VALUES
    ('set_starter', 'Bộ Khởi Đầu', 'Những món đầu tiên cho mọi linh vật, mua trong Cửa hàng.', '🌱', 10),
    ('set_scholar', 'Bộ Học Giả', 'Phần thưởng cho người chăm leo tháp tri thức.', '📚', 20),
    ('set_flame', 'Bộ Ngọn Lửa', 'Dành cho người giữ chuỗi học bền bỉ.', '🔥', 30),
    ('set_warrior', 'Bộ Chiến Binh', 'Chiến tích từ Đấu trường và Thi Đấu Cực Hạn.', '⚔️', 40),
    ('set_keeper', 'Bộ Người Nuôi', 'Cho người sưu tầm và chăm sóc linh vật.', '🐾', 50),
    ('set_rank', 'Bộ Thăng Cấp', 'Tự mở khi bạn lên cấp.', '⭐', 60),
    ('set_season', 'Bộ Mùa Giải', 'Trao cho người có thứ hạng khi mùa giải khép lại.', '🏆', 70),
    ('set_winter', 'Bộ Mùa Đông 2026', 'Quà sự kiện mùa đông, chỉ nhận trong thời gian sự kiện.', '❄️', 80),
    ('set_tet', 'Bộ Tết Đinh Mùi 2027', 'Quà Tết, chỉ nhận trong dịp Tết.', '🧧', 90),
    ('set_halloween', 'Bộ Halloween', 'Đồ hóa trang đêm Halloween.', '🎃', 100)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,
    icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order;

UPDATE accessories SET set_id = 'set_halloween', icon = '🎩' WHERE id = 'sparky_witch_hat';
UPDATE accessories SET set_id = 'set_starter', icon = '✨' WHERE id = 'aura_sparkle';
UPDATE accessories SET set_id = 'set_starter', icon = '🌈' WHERE id = 'aura_rainbow';

INSERT INTO accessories (id, name, description, price_coins, minimum_level, status, pet_id, slot, icon, set_id,
                         unlock_source, unlock_ref, event_starts_at, event_ends_at) VALUES
    ('head_sprout', 'Mầm Non Trên Đầu', 'Hai chiếc lá non mọc trên đầu linh vật.', 30, 1, 'ACTIVE', NULL, 'HEAD', '🌱', 'set_starter', 'SHOP', NULL, NULL, NULL),
    ('head_beanie', 'Mũ Len Sọc', 'Mũ len sọc ấm áp có quả bông.', 80, 2, 'ACTIVE', NULL, 'HEAD', '🧶', 'set_starter', 'SHOP', NULL, NULL, NULL),
    ('aura_bubbles', 'Bong bóng xà phòng', 'Những bong bóng nhỏ lơ lửng quanh linh vật.', 90, 2, 'ACTIVE', NULL, 'AURA', '🫧', 'set_starter', 'SHOP', NULL, NULL, NULL),
    ('head_gradcap', 'Mũ Tốt Nghiệp', 'Nhận khi hoàn thành mốc học đầu tiên.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🎓', 'set_scholar', 'ACHIEVEMENT', 'first_step', NULL, NULL),
    ('aura_books', 'Vòng Sách Bay', 'Những trang sách xoay quanh linh vật.', 0, 1, 'ACTIVE', NULL, 'AURA', '📖', 'set_scholar', 'ACHIEVEMENT', 'climber', NULL, NULL),
    ('aura_tower', 'Hào Quang Tháp', 'Ánh sáng đỉnh tháp tỏa sau lưng.', 0, 1, 'ACTIVE', NULL, 'AURA', '🏯', 'set_scholar', 'ACHIEVEMENT', 'tower_master', NULL, NULL),
    ('head_headband', 'Băng Đô Ngọn Lửa', 'Băng đô đỏ của chuỗi học 7 ngày.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🔥', 'set_flame', 'ACHIEVEMENT', 'streak_7', NULL, NULL),
    ('aura_flame', 'Vầng Lửa Bất Diệt', 'Vòng lửa cho chuỗi học 30 ngày.', 0, 1, 'ACTIVE', NULL, 'AURA', '☄️', 'set_flame', 'ACHIEVEMENT', 'streak_30', NULL, NULL),
    ('head_helmet', 'Mũ Giáp Hiệp Sĩ', 'Kỷ niệm trận thắng Đấu hạng đầu tiên.', 0, 1, 'ACTIVE', NULL, 'HEAD', '⚔️', 'set_warrior', 'ACHIEVEMENT', 'first_win', NULL, NULL),
    ('aura_thunder', 'Sấm Sét Vô Địch', 'Tia sét lóe quanh nhà vô địch.', 0, 1, 'ACTIVE', NULL, 'AURA', '⚡', 'set_warrior', 'ACHIEVEMENT', 'champion', NULL, NULL),
    ('aura_extreme', 'Hào Quang Cực Hạn', 'Vầng đỏ rực của người vượt giới hạn.', 0, 1, 'ACTIVE', NULL, 'AURA', '💥', 'set_warrior', 'ACHIEVEMENT', 'extreme', NULL, NULL),
    ('head_bear_ears', 'Tai Gấu Bông', 'Cho người sở hữu 3 linh vật.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🐻', 'set_keeper', 'ACHIEVEMENT', 'pets_3', NULL, NULL),
    ('aura_hearts', 'Trái Tim Bay', 'Những trái tim nhỏ bay lên quanh linh vật.', 0, 1, 'ACTIVE', NULL, 'AURA', '💕', 'set_keeper', 'ACHIEVEMENT', 'care_10', NULL, NULL),
    ('head_tiara', 'Vương Miện Đá Quý', 'Cho nhà tạo mẫu có 5 món đồ.', 0, 1, 'ACTIVE', NULL, 'HEAD', '💎', 'set_keeper', 'ACHIEVEMENT', 'items_5', NULL, NULL),
    ('head_circlet_bronze', 'Vòng Sao Đồng', 'Tự mở khi đạt Cấp 2 (Tập sự).', 0, 1, 'ACTIVE', NULL, 'HEAD', '🥉', 'set_rank', 'LEVEL', '2', NULL, NULL),
    ('head_circlet_silver', 'Vòng Sao Bạc', 'Tự mở khi đạt Cấp 4 (Thông thái II).', 0, 1, 'ACTIVE', NULL, 'HEAD', '🥈', 'set_rank', 'LEVEL', '4', NULL, NULL),
    ('head_circlet_gold', 'Vòng Sao Vàng', 'Tự mở khi đạt Cấp 6 (Đại sư).', 0, 1, 'ACTIVE', NULL, 'HEAD', '🥇', 'set_rank', 'LEVEL', '6', NULL, NULL),
    ('head_season_cap', 'Mũ Lưỡi Trai Mùa Giải', 'Có tên trên bảng xếp hạng khi mùa giải kết thúc.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🧢', 'set_season', 'SEASON', '100', NULL, NULL),
    ('head_laurel', 'Vòng Nguyệt Quế', 'Lọt top 10 một mùa giải.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🌿', 'set_season', 'SEASON', '10', NULL, NULL),
    ('aura_podium', 'Hào Quang Bục Vinh Quang', 'Lọt top 3 một mùa giải.', 0, 1, 'ACTIVE', NULL, 'AURA', '🏅', 'set_season', 'SEASON', '3', NULL, NULL),
    ('aura_crown', 'Vương Miện Mùa Giải', 'Hạng 1 một mùa giải.', 0, 1, 'ACTIVE', NULL, 'AURA', '👑', 'set_season', 'SEASON', '1', NULL, NULL),
    ('aura_snow', 'Tuyết Rơi', 'Những bông tuyết nhẹ rơi quanh linh vật.', 0, 1, 'ACTIVE', NULL, 'AURA', '🌨️', 'set_winter', 'EVENT', 'winter_2026', '2026-12-01 00:00+07', '2027-01-01 00:00+07'),
    ('head_santa', 'Mũ Ông Già Noel', 'Mũ đỏ viền bông trắng mùa đông 2026.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🎅', 'set_winter', 'EVENT', 'winter_2026', '2026-12-01 00:00+07', '2027-01-01 00:00+07'),
    ('aura_lixi', 'Mưa Lì Xì', 'Bao lì xì đỏ rơi quanh linh vật.', 0, 1, 'ACTIVE', NULL, 'AURA', '🧧', 'set_tet', 'EVENT', 'tet_2027', '2027-01-29 00:00+07', '2027-02-21 00:00+07'),
    ('head_mai', 'Hoa Mai Cài Đầu', 'Cành mai vàng may mắn ngày Tết.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🌼', 'set_tet', 'EVENT', 'tet_2027', '2027-01-29 00:00+07', '2027-02-21 00:00+07'),
    ('aura_pumpkin', 'Ánh Bí Ngô', 'Ánh cam ma mị đêm Halloween.', 0, 1, 'ACTIVE', NULL, 'AURA', '🎃', 'set_halloween', 'EVENT', 'halloween_2026', '2026-10-25 00:00+07', '2026-11-03 00:00+07'),
    ('head_pumpkin', 'Mũ Bí Ngô', 'Quả bí ngô khoét rỗng đội trên đầu.', 0, 1, 'ACTIVE', NULL, 'HEAD', '🎃', 'set_halloween', 'EVENT', 'halloween_2026', '2026-10-25 00:00+07', '2026-11-03 00:00+07')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, icon = EXCLUDED.icon,
    set_id = EXCLUDED.set_id, slot = EXCLUDED.slot, unlock_source = EXCLUDED.unlock_source, unlock_ref = EXCLUDED.unlock_ref,
    event_starts_at = EXCLUDED.event_starts_at, event_ends_at = EXCLUDED.event_ends_at;

GRANT SELECT ON accessory_sets TO thaptrithuc_v1_runtime;
GRANT UPDATE (icon, set_id, unlock_source, unlock_ref, event_starts_at, event_ends_at) ON accessories TO thaptrithuc_v1_runtime;
COMMIT;
