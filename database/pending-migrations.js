// Applies the additive migrations this version needs before the server starts taking requests.
// The app's own login cannot change the schema, so on Render this uses the database owner URL that
// render.yaml gives the service as DATABASE_URL, for this step only. If the schema is still behind
// afterwards the start fails, and Render keeps the previous version running.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const PENDING = [
  { file: '012_pet_energy.sql', table: 'user_pets', column: 'energy_at' }
];

async function missingMigrations(db) {
  const missing = [];
  for (const migration of PENDING) {
    const found = await db.queryOne(
      "SELECT 1 AS ok FROM pg_attribute WHERE attrelid = to_regclass('app_v1.' || $1) AND attname = $2 AND NOT attisdropped",
      [migration.table, migration.column]
    );
    if (!found) missing.push(migration);
  }
  return missing;
}

async function applyPendingMigrations(db, ownerUrl = process.env.NODE_ENV === 'production' ? process.env.DATABASE_URL : '') {
  const missing = await missingMigrations(db);
  if (!missing.length) return [];
  const names = missing.map(migration => migration.file).join(', ');
  if (!ownerUrl) throw new Error('Database is missing migrations: ' + names);

  // Render's internal host has no dot and no TLS; anything else must be encrypted.
  const internal = !new URL(ownerUrl).hostname.includes('.');
  const client = new Client({
    connectionString: ownerUrl, ssl: internal ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 15_000, lock_timeout: 15_000
  });
  await client.connect();
  try {
    for (const { file } of missing) {
      await client.query(readFileSync(path.join(__dirname, 'pg-v1', 'migrations', file), 'utf8'));
      console.log('[MIGRATION] Applied ' + file);
    }
  } finally {
    await client.end();
  }
  const still = await missingMigrations(db);
  if (still.length) throw new Error('Migrations did not take effect: ' + still.map(m => m.file).join(', '));
  return missing.map(migration => migration.file);
}

module.exports = { applyPendingMigrations };
