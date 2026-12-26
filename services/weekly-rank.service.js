// Hạng tuần: xếp theo EXP kiếm được từ 0 giờ thứ Hai (giờ Việt Nam). Bằng điểm thì ai đạt trước đứng trên.
// Quà tân thủ không tính. Tuần cũ được chốt vào lần đầu có người xem hạng sau khi tuần kết thúc (settleWeeks).
const db = require('../database/db');
const { formatPet } = require('./pet.service');
const { mutateCoinsInTransaction } = require('./wallet.service');

// Thưởng cho ba hạng đầu.
const REWARD_COINS = [100, 60, 40];
const BOARD_SIZE = 50;
const NEIGHBOURS = 2;

// Mốc bắt đầu và kết thúc của tuần này, và ngày bắt đầu tuần trước.
function readWeek(connection) {
  return connection.queryOne(`
    WITH week AS (SELECT date_trunc('week', clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS starts)
    SELECT starts::date::text AS week_start, (starts - interval '7 days')::date::text AS last_week_start,
      starts AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at,
      (starts + interval '7 days') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS ends_at
    FROM week
  `);
}

// Bảng xếp hạng của một tuần, chỉ gồm học viên đang hoạt động.
function readStandings(connection, weekStart) {
  return connection.query(`
    SELECT w.user_id, u.display_name, u.equipped_pet_id, w.rank_xp AS xp, w.reached_at, w.seen_rank, w.seen_at,
      row_number() OVER (ORDER BY w.rank_xp DESC, w.reached_at, w.user_id)::int AS rank
    FROM weekly_xp_usage AS w
    JOIN users AS u ON u.id = w.user_id AND u.role = 'LEARNER' AND u.disabled_at IS NULL
    WHERE w.week_start = $1::date AND w.rank_xp > 0
    ORDER BY rank
  `, [weekStart]);
}

// Người đứng ngay trên và số EXP cần để vượt (bằng điểm thì chưa vượt).
function nextTarget(standings, mine) {
  const above = mine && standings[mine.rank - 2];
  return above ? { display_name: above.display_name, rank: above.rank, xp_needed: above.xp - mine.xp + 1 } : null;
}

// Gắn thêm thú cưng đang đồng hành của từng người để hiển thị.
async function withPets(connection, rows, userId) {
  const ids = [...new Set(rows.map(row => row.equipped_pet_id).filter(Boolean))];
  const pets = ids.length
    ? await connection.query('SELECT id, name, image_path FROM pets WHERE id = ANY($1)', [ids]) : [];
  const byId = new Map(pets.map(pet => [pet.id, formatPet(pet)]));
  return rows.map(row => ({
    rank: row.rank, display_name: row.display_name, xp: row.xp,
    is_me: row.user_id === userId, pet: byId.get(row.equipped_pet_id) ?? null
  }));
}

// Một lần cộng EXP làm hạng tuần thay đổi ra sao; đọc ngay trong transaction vừa cộng điểm.
// previous_rank là null nếu đây là EXP đầu tiên trong tuần. Khi lên hạng thì gửi kèm hai người trên và hai người dưới,
// passed đánh dấu những người vừa bị vượt.
async function rankChange(tx, userId, week) {
  const standings = await readStandings(tx, week.week_start);
  const mine = standings.find(row => row.user_id === userId);
  if (!mine) return null; // quản trị viên không được xếp hạng
  const before = week.previous;
  const wasAhead = row => row.xp > before.xp
    || (row.xp === before.xp && new Date(row.reached_at) < new Date(before.reached_at));
  const others = standings.filter(row => row !== mine);
  const previousRank = before === null ? null : 1 + others.filter(wasAhead).length;
  const climbed = previousRank !== null && mine.rank < previousRank;
  let neighbours = [];
  if (climbed) {
    const around = standings.slice(Math.max(0, mine.rank - 1 - NEIGHBOURS), mine.rank + NEIGHBOURS);
    const passed = new Set(around.filter(row => row.rank > mine.rank && wasAhead(row)).map(row => row.rank));
    neighbours = (await withPets(tx, around, userId)).map(row => ({ ...row, passed: passed.has(row.rank) }));
  }
  return {
    rank: mine.rank, previous_rank: previousRank, climbed, week_xp: mine.xp, total: standings.length,
    next: nextTarget(standings, mine), neighbours
  };
}

// Lưu thứ hạng cuối của các tuần đã xong và thưởng ba người đầu. Nhiều yêu cầu gọi cùng lúc cũng chỉ thưởng một lần
// nhờ khóa chung và cột final_rank.
async function settleWeeks() {
  const week = await readWeek(db);
  const pending = await db.query(
    'SELECT week_start::text AS week_start FROM weekly_xp_usage WHERE week_start < $1::date AND rank_xp > 0'
      + ' GROUP BY week_start HAVING count(final_rank) = 0 ORDER BY week_start', [week.week_start]
  );
  for (const { week_start: weekStart } of pending) {
    await db.transaction(async tx => {
      await tx.queryOne("SELECT pg_advisory_xact_lock(hashtext('thap-tri-thuc-v1:weekly-rank-settle'))");
      if (await tx.queryOne('SELECT 1 FROM weekly_xp_usage WHERE week_start = $1::date AND final_rank IS NOT NULL LIMIT 1', [weekStart])) return;
      const standings = await readStandings(tx, weekStart);
      if (!standings.length) return;
      await tx.execute(
        'UPDATE weekly_xp_usage AS w SET final_rank = r.rank FROM unnest($2::uuid[], $3::int[]) AS r(user_id, rank)'
          + ' WHERE w.week_start = $1::date AND w.user_id = r.user_id',
        [weekStart, standings.map(row => row.user_id), standings.map(row => row.rank)]
      );
      // Khóa ví theo thứ tự id, giống lúc thưởng Boss, để hai việc không chờ vòng nhau.
      const winners = standings.slice(0, REWARD_COINS.length).sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
      for (const winner of winners) {
        await mutateCoinsInTransaction(tx, winner.user_id, REWARD_COINS[winner.rank - 1], 'WEEKLY_RANK_REWARD',
          { note: 'Hạng ' + winner.rank + ' tuần ' + weekStart.split('-').reverse().join('/') });
      }
    });
  }
}

// Chốt tuần bị lỗi thì vẫn cho xem bảng xếp hạng, lần sau thử lại.
async function settleQuietly() {
  try {
    await settleWeeks();
  } catch (error) {
    console.error('weekly rank settlement postponed:', error.message);
  }
}

// Hạng của tôi và mục tiêu kế tiếp.
const describeMine = (standings, mine) => mine
  ? { rank: mine.rank, xp: mine.xp, next: nextTarget(standings, mine) } : null;

// Bảng xếp hạng đầy đủ; ngoài 50 người đầu thì thêm dòng của chính mình.
async function getBoard(userId) {
  await settleQuietly();
  const week = await readWeek(db);
  const standings = await readStandings(db, week.week_start);
  const mine = standings.find(row => row.user_id === userId);
  const shown = standings.slice(0, BOARD_SIZE);
  if (mine && mine.rank > BOARD_SIZE) shown.push(mine);
  return {
    week_start: week.week_start, ends_at: week.ends_at, reward_coins: REWARD_COINS, total: standings.length,
    me: describeMine(standings, mine), rows: await withPets(db, shown, userId)
  };
}

// Phần hiện ở trang chủ: hạng của tôi, có ai vừa vượt không, và kết quả tuần trước (hiện một lần).
async function getHome(userId) {
  await settleQuietly();
  const week = await readWeek(db);
  const standings = await readStandings(db, week.week_start);
  const mine = standings.find(row => row.user_id === userId);

  let passed = null;
  if (mine && mine.seen_rank !== null && mine.rank > mine.seen_rank) {
    // Tìm người vừa vượt: nằm trên và mới có điểm sau lần tôi xem gần nhất. Có thể lẫn người vốn đã ở trên,
    // nên chỉ nêu tên khi số người khớp đúng với số bậc bị tụt.
    const above = standings.slice(0, mine.rank - 1);
    const scored = above.filter(row => new Date(row.reached_at) > new Date(mine.seen_at));
    const lost = mine.rank - mine.seen_rank;
    passed = { by: scored.length === lost ? scored.at(-1).display_name : null, count: lost, previous_rank: mine.seen_rank };
  }

  let lastWeek = null;
  const results = await db.query(
    'SELECT w.user_id, w.final_rank AS rank, w.rank_xp AS xp, w.seen_at, u.display_name, u.equipped_pet_id'
      + ' FROM weekly_xp_usage AS w JOIN users AS u ON u.id = w.user_id'
      + ' WHERE w.week_start = $1::date AND w.final_rank IS NOT NULL AND (w.final_rank <= 3 OR w.user_id = $2)'
      + ' ORDER BY w.final_rank', [week.last_week_start, userId]
  );
  const result = results.find(row => row.user_id === userId);
  if (result && !(result.seen_at && new Date(result.seen_at) >= new Date(week.starts_at))) {
    lastWeek = {
      week_start: week.last_week_start, rank: result.rank, xp: result.xp,
      coins_awarded: REWARD_COINS[result.rank - 1] ?? 0,
      // Tiền thưởng có thể vừa được trả sau khi trang tải số dư, nên đọc lại số dư mới nhất.
      coin_balance: (await db.queryOne('SELECT coin_balance FROM users WHERE id = $1', [userId])).coin_balance,
      top: await withPets(db, results.filter(row => row.rank <= 3), userId)
    };
  }
  return { me: describeMine(standings, mine), passed, last_week: lastWeek };
}

// Ghi nhận người học đã xem hạng, để lần sau chỉ báo thay đổi mới.
async function markSeen(userId) {
  const week = await readWeek(db);
  const mine = (await readStandings(db, week.week_start)).find(row => row.user_id === userId);
  if (mine) {
    await db.execute('UPDATE weekly_xp_usage SET seen_rank = $3, seen_at = clock_timestamp()'
      + ' WHERE user_id = $1 AND week_start = $2::date', [userId, week.week_start, mine.rank]);
  }
  await db.execute('UPDATE weekly_xp_usage SET seen_rank = final_rank, seen_at = clock_timestamp()'
    + ' WHERE user_id = $1 AND week_start = $2::date AND final_rank IS NOT NULL AND (seen_at IS NULL OR seen_at < $3)',
  [userId, week.last_week_start, week.starts_at]);
  return { rank: mine?.rank ?? null };
}

module.exports = { REWARD_COINS, rankChange, settleWeeks, getBoard, getHome, markSeen };
