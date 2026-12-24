// One-off: bring the Render production database up to migrations 003-011 before deploying.
//   1. Reads the database OWNER url from RENDER_ADMIN_DATABASE_URL (Render dashboard > database >
//      Connections > External Database URL). The app's own V1_DATABASE_URL cannot run DDL.
//   2. Takes a full pg_dump backup first (Docker postgres image), outside the repository.
//   3. Applies each migration in order, each in its own transaction; stops at the first error, so a
//      failure leaves the earlier (additive) migrations applied and the running site untouched.
// Every migration is written to be safe to run more than once.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const MIGRATIONS = [
  '003_pet_accessories.sql', '004_cosmetics_progression.sql', '005_ui_themes.sql',
  '006_question_bank_and_stats.sql', '007_daily_challenge.sql', '008_memory_cards.sql',
  '009_world_boss.sql', '010_match_pet_skills.sql', '011_weekly_rank.sql'
];
const CHECK_TABLES = [
  ['003', 'user_pet_accessories'], ['004', 'accessory_sets'], ['005', 'ui_themes'],
  ['006', 'user_question_stats'], ['007', 'daily_challenge_runs'], ['008', 'memory_game_runs'],
  ['009', 'world_bosses'], ['010', 'match_pet_skills']
];

async function state(client) {
  const rows = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'app_v1' AND table_name = ANY($1)",
    [CHECK_TABLES.map(([, table]) => table)]
  );
  const present = new Set(rows.rows.map(row => row.table_name));
  return CHECK_TABLES.map(([no, table]) => `${no} ${present.has(table) ? '✓' : '·'} ${table}`).join('\n');
}

// Asks for the URL in the terminal without echoing it, so it never shows on screen or in history.
function askHidden(question) {
  return new Promise(resolve => {
    const readline = require('node:readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = text => { if (text.includes(question)) process.stdout.write(text); };
    rl.question(question, answer => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

async function main() {
  const raw = process.env.RENDER_ADMIN_DATABASE_URL
    || (process.stdin.isTTY ? await askHidden('Dán External Database URL của Render rồi nhấn Enter (sẽ không hiện ra): ') : '');
  if (!raw) throw new Error('Đặt RENDER_ADMIN_DATABASE_URL (External Database URL của database trên Render) rồi chạy lại.');
  const url = new URL(raw);
  if (!/render\.com$/.test(url.hostname)) throw new Error('URL không phải database trên Render: ' + url.hostname);

  const client = new Client({ connectionString: raw, ssl: { rejectUnauthorized: true } });
  await client.connect();
  try {
    const who = (await client.query(
      "SELECT current_user AS login, current_database() AS db, version() AS version,"
        + " has_schema_privilege(current_user, 'app_v1', 'CREATE') AS can_create"
    )).rows[0];
    console.log(`Kết nối: ${who.login}@${who.db}\n${who.version.split(',')[0]}`);
    if (!who.can_create) throw new Error('Tài khoản này không có quyền sửa schema app_v1. Hãy dùng URL của chủ database.');
    console.log('\nTrước khi chạy:\n' + await state(client));

    const major = Number((await client.query('SHOW server_version_num')).rows[0].server_version_num.slice(0, -4));
    const backupDir = path.resolve(__dirname, '..', '..', 'render-backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const file = path.join(backupDir, `before-003-011-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
    console.log(`\nĐang sao lưu vào ${file} ...`);
    const dump = execFileSync('docker', ['run', '--rm', '-e', 'PGURL', `postgres:${Math.max(major, 16)}`,
      'sh', '-c', 'pg_dump -Fc "$PGURL"'], { env: { ...process.env, PGURL: raw }, maxBuffer: 1 << 30 });
    if (dump.length < 1024) throw new Error('Bản sao lưu quá nhỏ, dừng lại để an toàn.');
    fs.writeFileSync(file, dump);
    console.log(`Đã sao lưu ${(dump.length / 1024).toFixed(0)} KB.`);

    // A migration whose table already exists was applied earlier; later migrations change the same
    // rows, so running an old one again is not safe. Only the missing ones run.
    const existing = new Set((await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'app_v1'"
    )).rows.map(row => row.table_name));
    for (const [index, name] of MIGRATIONS.entries()) {
      if (existing.has(CHECK_TABLES[index][1])) {
        console.log(`Bỏ qua ${name} (đã có)`);
        continue;
      }
      const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'pg-v1', 'migrations', name), 'utf8');
      process.stdout.write(`Chạy ${name} ... `);
      try {
        await client.query(sql);
        console.log('OK');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.log('LỖI');
        throw new Error(`${name}: ${error.message}${error.detail ? ' (' + error.detail + ')' : ''}`);
      }
    }
    console.log('\nSau khi chạy:\n' + await state(client));
    console.log('\nXONG: database Render đã có đủ 003-011.');
  } finally {
    await client.end();
  }
}

main().catch(error => {
  console.error('\nDỪNG: ' + error.message);
  process.exitCode = 1;
});
