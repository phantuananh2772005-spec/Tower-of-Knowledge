// Weekly rank: learners ordered by the EXP they earned since Monday 00:00 (Vietnam time).
// Whoever reached a score first stays ahead on a tie. The starter gift does not count.
// A finished week is closed the first time anyone asks for ranks after it ended (settleWeeks).
const db = require('../database/db');
const { formatPet } = require('./pet.service');
const { mutateCoinsInTransaction } = require('./wallet.service');

const REWARD_COINS = [100, 60, 40];
const BOARD_SIZE = 50;
const NEIGHBOURS = 2;

function readWeek(connection) {
  return connection.queryOne(`
    WITH week AS (SELECT date_trunc('week', clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS starts)
    SELECT starts::date::text AS week_start, (starts - interval '7 days')::date::text AS last_week_start,
      starts AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at,
      (starts + interval '7 days') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS ends_at
    FROM week
  `);
}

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

// The learner one place above, and the EXP needed to pass them (a tie is not enough).
function nextTarget(standings, mine) {
  const above = mine && standings[mine.rank - 2];
  return above ? { display_name: above.display_name, rank: above.rank, xp_needed: above.xp - mine.xp + 1 } : null;
}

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

/*
 * What one EXP award did to the learner's weekly rank, read in the transaction that made it.
 * previous_rank is null for the first EXP of the week. The neighbours (two above, two below) are
 * sent only when the rank went up; `passed` marks the ones the learner has just overtaken.
 */
async function rankChange(tx, userId, week) {
  const standings = await readStandings(tx, week.week_start);
  const mine = standings.find(row => row.user_id === userId);
  if (!mine) return null; // administrators are not ranked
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

// Store the final ranks of every finished week and pay its top three. Safe to call at any time and
// from several requests at once: the advisory lock and final_rank keep it to one payment.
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
      // Wallets are locked in id order, like the boss settlement, so the two cannot deadlock.
      const winners = standings.slice(0, REWARD_COINS.length).sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
      for (const winner of winners) {
        await mutateCoinsInTransaction(tx, winner.user_id, REWARD_COINS[winner.rank - 1], 'WEEKLY_RANK_REWARD',
          { note: 'Hạng ' + winner.rank + ' tuần ' + weekStart.split('-').reverse().join('/') });
      }
    });
  }
}

async function settleQuietly() {
  try {
    await settleWeeks();
  } catch (error) {
    console.error('weekly rank settlement postponed:', error.message);
  }
}

const describeMine = (standings, mine) => mine
  ? { rank: mine.rank, xp: mine.xp, next: nextTarget(standings, mine) } : null;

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

// For the home page: my rank, whether I was passed since I last looked, and last week's result once.
async function getHome(userId) {
  await settleQuietly();
  const week = await readWeek(db);
  const standings = await readStandings(db, week.week_start);
  const mine = standings.find(row => row.user_id === userId);

  let passed = null;
  if (mine && mine.seen_rank !== null && mine.rank > mine.seen_rank) {
    // Everyone above me who scored since I looked. Someone already above may be among them, so a name
    // is given only when these are exactly the places I lost.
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
      // The prize may have been paid a moment ago, after the page loaded its balance.
      coin_balance: (await db.queryOne('SELECT coin_balance FROM users WHERE id = $1', [userId])).coin_balance,
      top: await withPets(db, results.filter(row => row.rank <= 3), userId)
    };
  }
  return { me: describeMine(standings, mine), passed, last_week: lastWeek };
}

// The learner has seen their current rank (and, with it, last week's summary).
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
