import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, q } from './db.js';

export const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database/migrations');

const files = async () => (await readdir(migrationsDir)).filter(f => /^\d+_.+\.sql$/.test(f)).sort();

export const status = async () => {
  const [{ exists }] = await q("select to_regclass('schema_migrations') is not null as exists");
  const applied = exists ? await q('select version, applied_at from schema_migrations order by version') : [];
  const done = new Set(applied.map(r => r.version));
  const pending = (await files()).map(f => f.slice(0, -4)).filter(v => !done.has(v));
  return { applied, pending };
};

export const migrate = async () => {
  const client = await pool.connect();
  const ran = [];
  try {
    await client.query('select pg_advisory_lock(11011)');
    await client.query('create table if not exists schema_migrations(version text primary key, applied_at timestamptz not null default now())');
    const done = new Set((await client.query('select version from schema_migrations')).rows.map(r => r.version));
    for (const file of await files()) {
      const version = file.slice(0, -4);
      if (done.has(version)) continue;
      const sql = await readFile(path.join(migrationsDir, file), 'utf8');
      try {
        await client.query('begin');
        await client.query(sql);
        await client.query('insert into schema_migrations(version) values($1)', [version]);
        await client.query('commit');
        ran.push(version);
      } catch (e) {
        await client.query('rollback');
        throw new Error(`migration ${version} failed: ${e.message}`);
      }
    }
  } finally {
    await client.query('select pg_advisory_unlock(11011)').catch(() => {});
    client.release();
  }
  return ran;
};
