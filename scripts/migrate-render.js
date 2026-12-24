// Bring the Render production database up to date. Two steps, because the site keeps serving while the
// database changes:
//   node scripts/migrate-render.js upgrade    002-012, before the new code is deployed
//   node scripts/migrate-render.js cleanup    013, after the new code is live (removes old columns)
// Reads the database OWNER url from RENDER_ADMIN_DATABASE_URL (Render dashboard > database >
// Connections > External Database URL). The app's own V1_DATABASE_URL cannot run DDL.
// Takes a full pg_dump backup first (Docker postgres image), outside the repository, then applies the
// missing migrations in order, each in its own transaction, and stops at the first error.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const column = (table, name) => "EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'app_v1'"
  + ` AND table_name = '${table}' AND column_name = '${name}')`;
const table = name => `to_regclass('app_v1.${name}') IS NOT NULL`;
// Each migration with the question "has it run already?". Later migrations change the same rows, so an
// old one is never run again.
const MIGRATIONS = [
  ['003_pet_accessories.sql', table('user_pet_accessories')],
  ['004_cosmetics_progression.sql', table('accessory_sets')],
  ['005_ui_themes.sql', table('ui_themes')],
  ['006_question_bank_and_stats.sql', table('user_question_stats')],
  ['007_daily_challenge.sql', table('daily_challenge_runs')],
  ['008_memory_cards.sql', table('memory_game_runs')],
  ['009_world_boss.sql', table('world_bosses')],
  ['010_match_pet_skills.sql', table('match_pet_skills')],
  ['011_weekly_rank.sql', column('weekly_xp_usage', 'rank_xp')],
  ['012_schema_reform.sql', table('xp_ledger')],
  ['013_schema_reform_cleanup.sql', 'NOT ' + column('milestone_progress', 'memory')]
];
const CLEANUP = '013_schema_reform_cleanup.sql';

async function pendingMigrations(client) {
  const { rows } = await client.query(
    'SELECT ' + MIGRATIONS.map(([, applied], index) => `${applied} AS m${index}`).join(', '));
  return MIGRATIONS.filter((_, index) => !rows[0]['m' + index]).map(([name]) => name);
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
  const step = process.argv[2];
  if (step !== 'upgrade' && step !== 'cleanup') throw new Error('Chọn upgrade (trước khi deploy) hoặc cleanup (sau khi deploy).');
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
    const pending = await pendingMigrations(client);
    if (step === 'cleanup' && pending.some(name => name !== CLEANUP)) throw new Error('Hãy chạy upgrade và deploy trước.');
    const wanted = pending.filter(name => (name === CLEANUP) === (step === 'cleanup'));
    if (!wanted.length) { console.log('\nKhông còn gì để chạy.'); return; }
    console.log('\nSẽ chạy: ' + wanted.join(', '));

    const major = Number((await client.query('SHOW server_version_num')).rows[0].server_version_num.slice(0, -4));
    const backupDir = path.resolve(__dirname, '..', '..', 'render-backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const file = path.join(backupDir, `before-${step}-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
    console.log(`\nĐang sao lưu vào ${file} ...`);
    const dump = execFileSync('docker', ['run', '--rm', '-e', 'PGURL', `postgres:${Math.max(major, 16)}`,
      'sh', '-c', 'pg_dump -Fc "$PGURL"'], { env: { ...process.env, PGURL: raw }, maxBuffer: 1 << 30 });
    if (dump.length < 1024) throw new Error('Bản sao lưu quá nhỏ, dừng lại để an toàn.');
    fs.writeFileSync(file, dump);
    console.log(`Đã sao lưu ${(dump.length / 1024).toFixed(0)} KB.`);

    for (const name of wanted) {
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
    console.log('\nXONG.');
  } finally {
    await client.end();
  }
}

main().catch(error => {
  console.error('\nDỪNG: ' + error.message);
  process.exitCode = 1;
});
