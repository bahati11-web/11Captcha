import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { writeFile, readFile, readdir, stat, unlink, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, q } from './db.js';
import { status } from './migrate.js';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NAME = /^11captcha-[0-9TZ-]+\.json\.gz$/;
const TABLES = ['admins', 'sites', 'blocked_ips', 'settings', 'events'];

export const backupDir = () => path.resolve(process.env.BACKUP_DIR || path.join(root, 'backups'));
export const backupPath = name => (NAME.test(String(name)) ? path.join(backupDir(), name) : null);

export const exportData = async ({ events = true } = {}) => {
  const { applied } = await status();
  const tables = {};
  for (const t of TABLES) tables[t] = t === 'events' && !events ? [] : await q(`select * from ${t}`);
  return { format: 1, created: new Date().toISOString(), migrations: applied.map(m => m.version), tables };
};

export const createBackup = async (opts = {}) => {
  const dir = backupDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name = '11captcha-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json.gz';
  const buf = await gzip(Buffer.from(JSON.stringify(await exportData(opts))));
  await writeFile(path.join(dir, name), buf, { mode: 0o600 });
  return { name, size: buf.length, created: new Date().toISOString() };
};

export const listBackups = async () => {
  const dir = backupDir();
  const names = (await readdir(dir).catch(() => [])).filter(n => NAME.test(n)).sort().reverse();
  return Promise.all(names.map(async name => {
    const info = await stat(path.join(dir, name));
    return { name, size: info.size, created: info.mtime.toISOString() };
  }));
};

export const deleteBackup = async name => {
  const file = backupPath(name);
  if (!file) return false;
  return unlink(file).then(() => true, () => false);
};

export const pruneBackups = async keep => {
  const list = await listBackups();
  for (const b of list.slice(Math.max(keep, 1))) await deleteBackup(b.name);
};

export const restoreBackup = async file => {
  let data;
  try {
    data = JSON.parse((await gunzip(await readFile(file))).toString());
  } catch {
    throw new Error('invalid_backup');
  }
  if (!data || data.format !== 1 || typeof data.tables !== 'object') throw new Error('invalid_backup');
  const applied = new Set((await status()).applied.map(m => m.version));
  for (const v of data.migrations || []) if (!applied.has(v)) throw new Error('backup_newer_than_database');
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('delete from admins');
    await client.query('delete from settings');
    for (const t of TABLES) {
      const rows = Array.isArray(data.tables[t]) ? data.tables[t] : [];
      if (!rows.length) continue;
      const known = new Set((await client.query("select column_name from information_schema.columns where table_schema = current_schema() and table_name = $1", [t])).rows.map(r => r.column_name));
      const cols = Object.keys(rows[0]).filter(c => known.has(c));
      const list = cols.map(c => `"${c}"`).join(', ');
      await client.query(`insert into ${t}(${list}) select ${list} from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(rows)]);
    }
    for (const [t, col] of [['admins', 'id'], ['sites', 'id'], ['blocked_ips', 'id'], ['events', 'id']]) {
      await client.query(`select setval(pg_get_serial_sequence('${t}', '${col}'), greatest((select coalesce(max(${col}), 0) from ${t}), 1))`);
    }
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  return Object.fromEntries(TABLES.map(t => [t, (data.tables[t] || []).length]));
};
