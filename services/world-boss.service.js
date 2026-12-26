// Boss mùa: mỗi câu trả lời đúng (trên tháp và ở thử thách ngày) gây sát thương lên một Boss chung của mọi người.
// Boss gục thì ai đánh trúng cũng được thưởng và Boss mạnh hơn xuất hiện.
// Thưởng được trả ở transaction riêng (settleRewards), để không giữ khóa ví của người khác trong lúc lưu câu trả lời.
const db = require('../database/db');
const { awardRepeatXpInTransaction } = require('./economy.service');
const { mutateCoinsInTransaction } = require('./wallet.service');
const { DAMAGE_BY_BLOOM, strikeDamage } = require('../core/rules/study-power.rules');

// Mỗi Boss cần có hình cùng tên trong public/js/season-boss.js.
const BOSSES = [
  { name: 'Rồng Lãng Quên', art: '🐉' },
  { name: 'Golem Mơ Hồ', art: '🗿' },
  { name: 'Hydra Nhầm Lẫn', art: '🐍' },
  { name: 'Bọ Cạp Học Vẹt', art: '🦂' },
  { name: 'Quỷ Xao Nhãng', art: '👹' },
  { name: 'Đại Bàng Trì Hoãn', art: '🦅' }
];
// Mỗi người gây tối đa 300 sát thương mỗi ngày. Máu Boss tăng theo số người đang học và theo bậc.
const DAILY_DAMAGE_CAP = 300;
const BASE_HP = 1200;
const HP_PER_ACTIVE_LEARNER = 300;
const TIER_GROWTH = 1.5;
const REWARD_XP = 40;

// Thưởng: 30 Xu cơ bản, thêm theo sát thương (tối đa 70), thêm nữa cho ba người gây nhiều nhất.
function rewardCoins(damage, rank) {
  const bonus = rank === 1 ? 50 : rank === 2 ? 30 : rank === 3 ? 20 : 0;
  return 30 + Math.min(70, Math.floor(damage / 10)) + bonus;
}

// Lịch mùa giống mùa đấu hạng, chỉ đọc chứ không mở hay đóng mùa.
function seasonWindow(connection) {
  return connection.queryOne(`
    WITH s AS (
      SELECT clock_timestamp() AS now, greatest(1, 1 + floor(extract(epoch FROM (clock_timestamp() - v1_first_season_start()))
        / (v1_season_length_days() * 86400)))::int AS season_no
    )
    SELECT now, season_no,
      v1_first_season_start() + interval '1 second' * ((season_no::bigint - 1) * v1_season_length_days() * 86400) AS starts_at,
      v1_first_season_start() + interval '1 second' * (season_no::bigint * v1_season_length_days() * 86400) AS ends_at,
      (now AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day
    FROM s
  `);
}

const BOSS_COLUMNS = 'id, season_no, tier, name, max_hp, started_at, defeated_at';
// Biểu tượng của Boss.
const artOf = name => BOSSES.find(boss => boss.name === name)?.art ?? '👾';

// Boss còn sống của mùa này; con trước đã gục thì sinh con kế tiếp.
async function ensureBoss(tx) {
  const season = await seasonWindow(tx);
  const alive = await tx.queryOne(
    'SELECT ' + BOSS_COLUMNS + ' FROM world_bosses WHERE season_no = $1 AND defeated_at IS NULL', [season.season_no]
  );
  if (alive) return { boss: alive, season };
  await tx.queryOne("SELECT pg_advisory_xact_lock(hashtext('thap-tri-thuc-v1:world-boss-spawn'))");
  // Kiểm lại sau khi có khóa: có thể yêu cầu khác vừa sinh Boss xong.
  const again = await tx.queryOne(
    'SELECT ' + BOSS_COLUMNS + ' FROM world_bosses WHERE season_no = $1 AND defeated_at IS NULL', [season.season_no]
  );
  if (again) return { boss: again, season };
  const { tier } = await tx.queryOne(
    'SELECT coalesce(max(tier), 0)::int + 1 AS tier FROM world_bosses WHERE season_no = $1', [season.season_no]
  );
  const { active } = await tx.queryOne(`
    SELECT greatest(1, count(DISTINCT s.user_id))::int AS active
    FROM study_sessions s JOIN users u ON u.id = s.user_id AND u.role = 'LEARNER' AND u.disabled_at IS NULL
    WHERE s.finished_at > clock_timestamp() - interval '14 days'
  `);
  const maxHp = Math.round((BASE_HP + HP_PER_ACTIVE_LEARNER * active) * TIER_GROWTH ** (tier - 1) / 50) * 50;
  const look = BOSSES[(season.season_no + tier - 2) % BOSSES.length];
  const boss = await tx.queryOne(
    'INSERT INTO world_bosses (season_no, tier, name, max_hp, started_at)'
      + ' VALUES ($1, $2, $3, $4, clock_timestamp()) RETURNING ' + BOSS_COLUMNS,
    [season.season_no, tier, look.name, maxHp]
  );
  return { boss, season };
}

// Tổng sát thương và số người đã đánh.
function totalDamage(connection, bossId) {
  return connection.queryOne(
    'SELECT coalesce(sum(damage), 0)::int AS damage, count(*) FILTER (WHERE damage > 0)::int AS heroes'
      + ' FROM world_boss_hits WHERE boss_id = $1', [bossId]
  );
}

// Gây sát thương, gọi trong transaction đang lưu câu trả lời đúng. Dùng SAVEPOINT: phần Boss lỗi thì chỉ hủy phần Boss,
// câu trả lời vẫn được lưu. Trả về null nếu không gây sát thương.
// power gồm chuỗi câu đúng trong chặng và thế mạnh thú cưng (chỉ có khi học trên tháp).
async function strikeBoss(tx, userId, questionId, power = {}) {
  await tx.execute('SAVEPOINT world_boss_strike');
  try {
    const question = await tx.queryOne(
      'SELECT q.bloom_level FROM v_question_bank q JOIN enrollments e ON e.subject_id = q.subject_id AND e.user_id = $1'
        + ' WHERE q.id = $2', [userId, questionId]
    );
    if (!question) {
      await tx.execute('RELEASE SAVEPOINT world_boss_strike');
      return null;
    }
    const { boss, season } = await ensureBoss(tx);
    const strike = strikeDamage(question.bloom_level, power);
    const today = await tx.queryOne(
      'INSERT INTO world_boss_daily_damage AS d (user_id, day, damage) VALUES ($1, $2::date, 0)'
        + ' ON CONFLICT (user_id, day) DO UPDATE SET damage = d.damage RETURNING damage',
      [userId, season.day]
    );
    const damage = Math.min(strike.damage, DAILY_DAMAGE_CAP - today.damage);
    if (damage <= 0) {
      await tx.execute('RELEASE SAVEPOINT world_boss_strike');
      return { damage: 0, capped: true, boss_name: boss.name, today_damage: today.damage, daily_cap: DAILY_DAMAGE_CAP };
    }
    await tx.execute('UPDATE world_boss_daily_damage SET damage = damage + $3 WHERE user_id = $1 AND day = $2::date',
      [userId, season.day, damage]);
    await tx.execute(
      'INSERT INTO world_boss_hits AS h (boss_id, user_id, damage, hits, last_hit_at) VALUES ($1, $2, $3, 1, clock_timestamp())'
        + ' ON CONFLICT (boss_id, user_id) DO UPDATE SET damage = h.damage + EXCLUDED.damage, hits = h.hits + 1,'
        + ' last_hit_at = EXCLUDED.last_hit_at',
      [boss.id, userId, damage]
    );
    const dealt = await totalDamage(tx, boss.id);
    let defeated = false;
    if (dealt.damage >= boss.max_hp) {
      // Hai người cùng ra đòn cuối thì chỉ một người được tính là hạ Boss.
      const locked = await tx.queryOne('SELECT defeated_at FROM world_bosses WHERE id = $1 FOR NO KEY UPDATE', [boss.id]);
      if (!locked.defeated_at) {
        await tx.execute('UPDATE world_bosses SET defeated_at = clock_timestamp() WHERE id = $1', [boss.id]);
        defeated = true;
      }
    }
    await tx.execute('RELEASE SAVEPOINT world_boss_strike');
    return {
      damage, capped: today.damage + damage >= DAILY_DAMAGE_CAP, defeated, boss_name: boss.name, art: artOf(boss.name),
      combo: strike.combo, pet_bonus: strike.pet_bonus,
      today_damage: today.damage + damage, daily_cap: DAILY_DAMAGE_CAP,
      hp_left: Math.max(0, boss.max_hp - dealt.damage), max_hp: boss.max_hp
    };
  } catch (error) {
    await tx.execute('ROLLBACK TO SAVEPOINT world_boss_strike');
    await tx.execute('RELEASE SAVEPOINT world_boss_strike');
    console.error('world boss strike skipped:', error.message);
    return null;
  }
}

// Trả thưởng cho mọi người đã đánh Boss vừa gục, gọi lại nhiều lần vẫn chỉ trả một lần.
// Dùng FOR NO KEY UPDATE vì FOR UPDATE sẽ vướng khóa ngoại của mỗi đòn đánh mới và có thể gây deadlock.
async function settleRewards() {
  const pending = await db.query(
    'SELECT DISTINCT b.id FROM world_bosses b JOIN world_boss_hits h ON h.boss_id = b.id'
      + ' WHERE b.defeated_at IS NOT NULL AND h.rewarded_at IS NULL AND h.damage > 0'
  );
  for (const { id } of pending) {
    await db.transaction(async tx => {
      await tx.queryOne('SELECT id FROM world_bosses WHERE id = $1 FOR NO KEY UPDATE', [id]);
      const ranks = await tx.query(
        'SELECT user_id, damage, rank() OVER (ORDER BY damage DESC)::int AS rank FROM world_boss_hits WHERE boss_id = $1 AND damage > 0',
        [id]
      );
      const rankOf = new Map(ranks.map(row => [row.user_id, row.rank]));
      const due = await tx.query(
        'SELECT user_id, damage FROM world_boss_hits WHERE boss_id = $1 AND rewarded_at IS NULL AND damage > 0'
          + ' ORDER BY user_id FOR UPDATE', [id]
      );
      const boss = await tx.queryOne('SELECT name, tier FROM world_bosses WHERE id = $1', [id]);
      for (const hit of due) {
        const coins = rewardCoins(hit.damage, rankOf.get(hit.user_id));
        await mutateCoinsInTransaction(tx, hit.user_id, coins, 'WORLD_BOSS_REWARD', { note: 'Hạ Boss ' + boss.name });
        const xp = await awardRepeatXpInTransaction(tx, hit.user_id, REWARD_XP, { kind: 'WORLD_BOSS_REWARD' });
        await tx.execute(
          'UPDATE world_boss_hits SET coins_awarded = $3, xp_awarded = $4, rewarded_at = clock_timestamp()'
            + ' WHERE boss_id = $1 AND user_id = $2', [id, hit.user_id, coins, xp.xp_awarded]
        );
      }
    });
  }
}

// Gọi sau khi câu trả lời hạ Boss đã lưu xong: trả thưởng ngay. Lỗi thì lần mở màn hình Boss kế tiếp sẽ trả lại.
function afterAnswer(result) {
  if (result?.boss_hit?.defeated) {
    settleRewards().catch(error => console.error('world boss settlement postponed:', error.message));
  }
  return result;
}

// Dữ liệu màn hình Boss: máu còn lại, người đánh nhiều nhất, phần của tôi, các Boss đã hạ.
async function getBossState(userId) {
  try {
    await settleRewards();
  } catch (error) {
    console.error('world boss settlement postponed:', error.message);
  }
  return db.transaction(async tx => {
    const { boss, season } = await ensureBoss(tx);
    const dealt = await totalDamage(tx, boss.id);
    const top = await tx.query(
      'SELECT h.user_id, coalesce(u.display_name, u.username) AS display_name, h.damage, h.hits'
        + ' FROM world_boss_hits h JOIN users u ON u.id = h.user_id WHERE h.boss_id = $1 AND h.damage > 0'
        + ' ORDER BY h.damage DESC, h.last_hit_at LIMIT 10', [boss.id]
    );
    const mine = userId ? await tx.queryOne(
      'SELECT damage, hits FROM world_boss_hits WHERE boss_id = $1 AND user_id = $2', [boss.id, userId]
    ) : null;
    const today = userId ? await tx.queryOne(
      'SELECT damage FROM world_boss_daily_damage WHERE user_id = $1 AND day = $2::date', [userId, season.day]
    ) : null;
    const fallen = await tx.query(
      'SELECT b.tier, b.name, b.max_hp, b.defeated_at, h.damage, h.coins_awarded, h.xp_awarded'
        + ' FROM world_bosses b LEFT JOIN world_boss_hits h ON h.boss_id = b.id AND h.user_id = $2'
        + ' WHERE b.season_no = $1 AND b.defeated_at IS NOT NULL ORDER BY b.tier DESC',
      [season.season_no, userId]
    );
    return {
      season_no: season.season_no,
      season_ends_at: season.ends_at,
      boss: {
        tier: boss.tier, name: boss.name, art: artOf(boss.name), max_hp: boss.max_hp,
        hp: Math.max(0, boss.max_hp - dealt.damage), heroes: dealt.heroes, started_at: boss.started_at
      },
      top,
      me: userId ? {
        damage: mine?.damage ?? 0, hits: mine?.hits ?? 0,
        today_damage: today?.damage ?? 0, daily_cap: DAILY_DAMAGE_CAP
      } : null,
      fallen: fallen.map(row => ({ ...row, art: artOf(row.name) })),
      damage_by_bloom: DAMAGE_BY_BLOOM
    };
  });
}

module.exports = { BOSSES, DAILY_DAMAGE_CAP, DAMAGE_BY_BLOOM, rewardCoins, ensureBoss, strikeBoss, settleRewards, afterAnswer, getBossState };
