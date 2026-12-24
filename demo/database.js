// A throwaway PostgreSQL for the demo. It runs from npm (embedded-postgres), keeps its files in
// demo/.data and is rebuilt on every run, so the developer's own database is never opened.
// DEMO_PG_URL=postgresql://postgres:...@127.0.0.1:port uses a running local PostgreSQL 16 instead
// (the thaptrithuc_v1 database there must not exist: the demo refuses to overwrite one it did not make).
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const DB = 'thaptrithuc_v1';
const APP = 'thaptrithuc_v1_app';
const PG_PORT = 55439;
const DATA = path.join(__dirname, '.data', 'pg');
const SQL = path.join(__dirname, '..', 'database', 'pg-v1');
const MARK = 'thap-tri-thuc-demo';

// The schema files are written for psql. Expand \ir, drop the other psql commands and the check that
// counts the tables of the first version.
function plainSql(file) {
  return fs.readFileSync(file, 'utf8')
    .replace(/^DO \$verify\$[\s\S]*?^\$verify\$;/m, '')
    .replace(/\s*\\gset/g, ';')
    .split(/\r?\n/)
    .map(line => {
      const include = line.match(/^\\ir\s+(\S+)/);
      if (include) return plainSql(path.join(path.dirname(file), include[1]));
      return line.startsWith('\\') ? '' : line;
    }).join('\n');
}

async function connect(url, database) {
  const target = new URL(url);
  target.pathname = '/' + database;
  const client = new Client({ connectionString: target.href });
  await client.connect();
  return client;
}

async function startDatabase() {
  let embedded = null;
  let url = process.env.DEMO_PG_URL;
  if (!url) {
    const { default: EmbeddedPostgres } = await import('embedded-postgres');
    fs.rmSync(DATA, { recursive: true, force: true });
    embedded = new EmbeddedPostgres({
      databaseDir: DATA, user: 'postgres', password: 'demo', port: PG_PORT, persistent: false,
      initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {}
    });
    await embedded.initialise();
    await embedded.start();
    url = `postgresql://postgres:demo@127.0.0.1:${PG_PORT}`;
  }

  const server = await connect(url, 'postgres');
  try {
    const existing = await server.query("SELECT shobj_description(oid, 'pg_database') AS mark FROM pg_database WHERE datname = $1", [DB]);
    if (existing.rows.length) {
      if (existing.rows[0].mark !== MARK) throw new Error(`Máy chủ này đã có database ${DB} không phải của demo, nên demo không ghi đè.`);
      await server.query(`DROP DATABASE ${DB} WITH (FORCE)`);
    }
    await server.query(`CREATE DATABASE ${DB} ENCODING 'UTF8' TEMPLATE template0`);
    await server.query(`COMMENT ON DATABASE ${DB} IS '${MARK}'`);
  } finally {
    await server.end();
  }

  const admin = await connect(url, DB);
  await admin.query(plainSql(path.join(SQL, '001_schema.sql')));
  await admin.query(plainSql(path.join(SQL, 'seed_reference.sql')));
  const migrations = fs.readdirSync(path.join(SQL, 'migrations')).filter(name => /^\d+_.*\.sql$/.test(name) && !name.includes('rollback')).sort();
  for (const name of migrations) await admin.query(plainSql(path.join(SQL, 'migrations', name)));
  await admin.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP}') THEN
      CREATE ROLE ${APP} LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE; END IF; END $$;
    ALTER ROLE ${APP} PASSWORD 'demo';
    GRANT thaptrithuc_v1_runtime TO ${APP};
    ALTER ROLE ${APP} IN DATABASE ${DB} SET search_path TO app_v1, pg_catalog;
    SET search_path TO app_v1, pg_catalog`);

  const { hostname, port } = new URL(url);
  return {
    admin,
    appUrl: `postgresql://${APP}:demo@${hostname}:${port}/${DB}`,
    async stop() {
      await admin.end().catch(() => {});
      await embedded?.stop().catch(() => {});
    }
  };
}

module.exports = { startDatabase };
