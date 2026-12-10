-- UI themes: whole-app looks (colours, buttons, panels and light decorations) sold in the Shop
-- for Xu, or handed out during a timed event. A user owns any number and wears at most one.
-- The look itself lives in public/js/ui-themes.js + public/css/ui-themes.css, keyed by id.
-- Safe to run more than once.
BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

CREATE TABLE IF NOT EXISTS ui_themes (
    id text PRIMARY KEY CHECK (id ~ '^theme_[a-z0-9_]+$'),
    name text NOT NULL CHECK (btrim(name) <> ''),
    tagline text NOT NULL DEFAULT '',
    description text NOT NULL DEFAULT '',
    icon text NOT NULL DEFAULT '🎨',
    price_coins integer NOT NULL DEFAULT 0 CHECK (price_coins >= 0),
    minimum_level integer NOT NULL DEFAULT 1 CHECK (minimum_level >= 1),
    status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'HIDDEN')),
    unlock_source text NOT NULL DEFAULT 'SHOP' CHECK (unlock_source IN ('SHOP', 'EVENT')),
    event_starts_at timestamptz,
    event_ends_at timestamptz,
    sort_order integer NOT NULL DEFAULT 0,
    CHECK ((unlock_source = 'EVENT') = (event_starts_at IS NOT NULL)
           AND (event_starts_at IS NULL) = (event_ends_at IS NULL)
           AND (event_ends_at IS NULL OR event_ends_at > event_starts_at))
);

CREATE TABLE IF NOT EXISTS user_ui_themes (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    theme_id text NOT NULL REFERENCES ui_themes (id) ON DELETE RESTRICT,
    acquired_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    acquired_via text NOT NULL DEFAULT 'SHOP' CHECK (acquired_via IN ('SHOP', 'EVENT', 'ADMIN')),
    equipped boolean NOT NULL DEFAULT false,
    PRIMARY KEY (user_id, theme_id)
);
-- At most one theme worn per user.
CREATE UNIQUE INDEX IF NOT EXISTS user_ui_themes_one_equipped ON user_ui_themes (user_id) WHERE equipped;

INSERT INTO ui_themes (id, name, tagline, description, icon, price_coins, minimum_level, sort_order) VALUES
    ('theme_sakura', 'Gió Hoa Anh Đào', 'Hồng phấn · cánh hoa bay',
     'Nền hồng phấn dịu, cành anh đào nở dần ở góc màn hình và những cánh hoa nhẹ nhàng trôi theo gió.', '🌸', 250, 1, 10),
    ('theme_winter', 'Đông Tuyết Ấm', 'Băng xanh · tuyết rơi',
     'Bảng màu băng giá, tuyết rơi lất phất, cột băng mọc dưới thanh tiêu đề và một chú người tuyết hay ló ra chào.', '❄️', 300, 1, 20),
    ('theme_ocean', 'Biển Sâu Lấp Lánh', 'Xanh ngọc · bong bóng',
     'Lặn xuống đại dương: ánh nắng gợn sóng, bong bóng nổi lên, rong biển đung đưa và đàn cá nhỏ bơi ngang.', '🐠', 350, 1, 30),
    ('theme_halloween', 'Đêm Bí Ngô', 'Tím đêm · cam bí ngô',
     'Dây bí ngô mọc dần dọc thanh menu, nhện thả tơ ở góc và một chú dơi thỉnh thoảng bay qua lại. Nút bấm cam rực như đèn lồng bí.', '🎃', 400, 1, 40),
    ('theme_tet', 'Xuân Đinh Mùi', 'Đỏ son · vàng kim',
     'Đèn lồng đỏ đung đưa, cành mai vàng nở từng bông, cánh mai rơi và dây pháo đỏ treo góc. Đón Tết Đinh Mùi 2027.', '🧧', 400, 1, 50),
    ('theme_galaxy', 'Dải Ngân Hà', 'Tím than · sao băng',
     'Bầu trời đêm đầy sao lấp lánh, thỉnh thoảng một vệt sao băng và chú tàu vũ trụ nhỏ bay ngang. Mở từ Cấp 3.', '🌌', 500, 3, 60)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, tagline = EXCLUDED.tagline, description = EXCLUDED.description,
    icon = EXCLUDED.icon, price_coins = EXCLUDED.price_coins, minimum_level = EXCLUDED.minimum_level,
    sort_order = EXCLUDED.sort_order;

GRANT SELECT ON ui_themes TO thaptrithuc_v1_runtime;
GRANT SELECT, INSERT ON user_ui_themes TO thaptrithuc_v1_runtime;
GRANT UPDATE (equipped) ON user_ui_themes TO thaptrithuc_v1_runtime;
COMMIT;
