#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../packages/server/env.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const cmd = args[0];
const flags = new Set(args.filter(a => a.startsWith('--')));
const positional = args.slice(1).filter(a => !a.startsWith('--'));
const port = process.env.PORT || 3011;
const run = (c, a) => spawnSync(c, a, { stdio: 'inherit', cwd: root, shell: process.platform === 'win32' });

const withDb = async fn => {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Run: 11captcha install');
    process.exit(1);
  }
  const { pool } = await import('../packages/server/db.js');
  try {
    return await fn();
  } finally {
    await pool.end();
  }
};

const commands = {
  async install() {
    const file = path.join(root, '.env');
    if (!existsSync(file)) {
      const password = randomBytes(16).toString('hex');
      writeFileSync(file, [
        `DATABASE_URL=postgres://captcha:${password}@localhost:5432/captcha`,
        `POSTGRES_PASSWORD=${password}`,
        `APP_SECRET=${randomBytes(32).toString('hex')}`,
        'PORT=3011',
        'ALLOW_REGISTER=false',
        'TRUST_PROXY=0',
        'COOKIE_SECURE=false',
        'BACKUP_INTERVAL_HOURS=24',
        'BACKUP_KEEP=7',
        ''
      ].join('\n'), { mode: 0o600 });
      console.log('Configuration written to .env');
    } else {
      console.log('.env already exists, keeping it');
    }
    if (run('npm', ['install']).status !== 0) process.exit(1);
    if (run('npm', ['run', 'build']).status !== 0) process.exit(1);
    console.log('Installation complete. Start PostgreSQL, then run: 11captcha start');
  },

  start() {
    const child = spawn(process.execPath, [path.join(root, 'packages/server/index.js')], { stdio: 'inherit', cwd: root, env: process.env });
    child.on('exit', code => process.exit(code ?? 0));
    for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
  },

  build() {
    process.exit(run('npm', ['run', 'build']).status || 0);
  },

  async update() {
    if (existsSync(path.join(root, '.git'))) {
      const r = run('git', ['pull', '--ff-only']);
      if (r.status !== 0) process.exit(r.status || 1);
    }
    if (run('npm', ['install']).status !== 0) process.exit(1);
    if (run('npm', ['run', 'build']).status !== 0) process.exit(1);
    await withDb(async () => {
      const { createBackup } = await import('../packages/server/backup.js');
      const { migrate } = await import('../packages/server/migrate.js');
      const b = await createBackup({ events: false });
      console.log('Safety backup: ' + b.name);
      const ran = await migrate();
      console.log(ran.length ? 'Applied migrations: ' + ran.join(', ') : 'Database is up to date');
    });
    console.log('Update complete. Restart the server to apply it.');
  },

  async status() {
    try {
      const j = await (await fetch(`http://localhost:${port}/health`)).json();
      console.log(`running, version ${j.version}, port ${port}`);
    } catch {
      console.log('stopped');
      process.exit(1);
    }
  },

  async migrate() {
    await withDb(async () => {
      const { migrate, status } = await import('../packages/server/migrate.js');
      if (flags.has('--status')) {
        const s = await status();
        s.applied.forEach(m => console.log('applied  ' + m.version));
        s.pending.forEach(v => console.log('pending  ' + v));
        return;
      }
      const ran = await migrate();
      console.log(ran.length ? 'Applied: ' + ran.join(', ') : 'Nothing to apply');
    });
  },

  async backup() {
    await withDb(async () => {
      const { createBackup, backupDir } = await import('../packages/server/backup.js');
      const b = await createBackup({ events: !flags.has('--no-events') });
      console.log(`Backup saved: ${path.join(backupDir(), b.name)} (${b.size} bytes)`);
    });
  },

  async restore() {
    const file = positional[0];
    if (!file || !existsSync(file)) {
      console.error('Usage: 11captcha restore <file.json.gz> [--yes]');
      process.exit(1);
    }
    if (!flags.has('--yes')) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question('This replaces all current data. Type "restore" to continue: ');
      rl.close();
      if (answer.trim() !== 'restore') {
        console.log('Cancelled');
        process.exit(1);
      }
    }
    await withDb(async () => {
      const { restoreBackup } = await import('../packages/server/backup.js');
      const counts = await restoreBackup(file);
      console.log('Restored: ' + Object.entries(counts).map(([t, n]) => `${t}=${n}`).join(', '));
    });
  }
};

if (!commands[cmd]) {
  console.log('Usage: 11captcha <install|start|build|update|status|migrate [--status]|backup [--no-events]|restore <file> [--yes]>');
  process.exit(cmd ? 1 : 0);
}

await commands[cmd]();
