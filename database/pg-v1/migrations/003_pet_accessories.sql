-- 003: phụ kiện linh thú. Mỗi món thuộc về một linh thú (HEAD: mũ, kính) hoặc dùng chung (AURA: hào quang);
-- mỗi linh thú nhớ món đang mặc, mỗi vị trí một món. Chạy lại nhiều lần không sao.

BEGIN;
SET LOCAL search_path = app_v1, pg_catalog;

ALTER TABLE accessories
    ADD COLUMN IF NOT EXISTS pet_id text REFERENCES pets (id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS slot text NOT NULL DEFAULT 'AURA';

UPDATE accessories SET pet_id = 'pet_sparky', slot = 'HEAD', status = 'ACTIVE'
WHERE id = 'sparky_witch_hat';

ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_check;
ALTER TABLE accessories ADD CONSTRAINT accessories_slot_check CHECK (slot IN ('HEAD', 'AURA'));
ALTER TABLE accessories DROP CONSTRAINT IF EXISTS accessories_slot_scope;
ALTER TABLE accessories ADD CONSTRAINT accessories_slot_scope CHECK ((slot = 'HEAD') = (pet_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS accessories_id_slot_key ON accessories (id, slot);

INSERT INTO accessories (id, name, description, price_coins, minimum_level, status, pet_id, slot)
VALUES
    ('aura_sparkle', 'Hào quang lấp lánh', 'Những đốm sáng nhỏ bay quanh linh vật. Dùng được cho mọi linh vật.', 60, 1, 'ACTIVE', NULL, 'AURA'),
    ('aura_rainbow', 'Vầng sáng cầu vồng', 'Một vòng sáng ngũ sắc tỏa sau lưng linh vật. Dùng được cho mọi linh vật.', 120, 3, 'ACTIVE', NULL, 'AURA')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_pet_accessories (
    user_id uuid NOT NULL,
    pet_id text NOT NULL,
    slot text NOT NULL CHECK (slot IN ('HEAD', 'AURA')),
    accessory_id text NOT NULL,
    PRIMARY KEY (user_id, pet_id, slot),
    FOREIGN KEY (user_id, pet_id) REFERENCES user_pets (user_id, pet_id) ON DELETE RESTRICT,
    FOREIGN KEY (user_id, accessory_id) REFERENCES user_accessories (user_id, accessory_id) ON DELETE RESTRICT,
    FOREIGN KEY (accessory_id, slot) REFERENCES accessories (id, slot) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS user_pet_accessories_accessory_idx ON user_pet_accessories (user_id, accessory_id);

-- Chuyển lựa chọn cũ (chung cả tài khoản) sang linh thú đang dùng, nếu món đó hợp.
-- Carry over the old account-wide choice onto the pet in use, where it fits that pet.
INSERT INTO user_pet_accessories (user_id, pet_id, slot, accessory_id)
SELECT u.id, u.equipped_pet_id, a.slot, a.id
FROM users AS u JOIN accessories AS a ON a.id = u.equipped_accessory_id
WHERE u.equipped_pet_id IS NOT NULL AND (a.pet_id IS NULL OR a.pet_id = u.equipped_pet_id)
ON CONFLICT DO NOTHING;

GRANT SELECT, INSERT, DELETE ON user_pet_accessories TO thaptrithuc_v1_runtime;
GRANT UPDATE (accessory_id) ON user_pet_accessories TO thaptrithuc_v1_runtime;
GRANT UPDATE (pet_id, slot) ON accessories TO thaptrithuc_v1_runtime;
COMMIT;
