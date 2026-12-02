import './env.js';
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { rand, sha256, hmac, hashPassword, verifyPassword, sign, unsign, newKeys } from '../core/index.js';
import { siteTypes, generate, types } from '../challenges/index.js';
import { pool, q } from './db.js';
import { migrate, status as migrationStatus } from './migrate.js';
import { limited, strike, penalty, banLeft, ipMatch, parseRule, originAllowed, hostOf } from './antispam.js';
import { evaluate } from './risk.js';
import { createBackup, listBackups, deleteBackup, backupPath, pruneBackups } from './backup.js';
import { serveDashboard } from './static.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(root, 'dashboard', 'dist');
const version = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')).version;
const port = Number(process.env.PORT) || 3011;
const hops = Number(process.env.TRUST_PROXY) || (process.env.TRUST_PROXY === 'true' ? 1 : 0);
const started = Date.now();
const SESSION_MS = 7 * 86400000;
const themes = ['light', 'dark'];
const SITE_COLS = 'id, name, domain, site_key, secret_hint, type, difficulty, lang, theme, allow_localhost, adaptive, block_automation, token_ttl, protection, rate_limit, created';
const DEFAULTS = { name: '', domain: '', type: 'pow', difficulty: 4, lang: 'en', theme: 'light', allow_localhost: false, adaptive: true, block_automation: true, token_ttl: 300, protection: 'standard', rate_limit: 600 };
const backupHours = process.env.BACKUP_INTERVAL_HOURS === undefined ? 24 : Number(process.env.BACKUP_INTERVAL_HOURS);
const backupKeep = Number(process.env.BACKUP_KEEP) || 7;

let appSecret = '';
let dummy = null;

const loadSecret = async () => {
  const env = process.env.APP_SECRET;
  if (env) {
    if (env.length < 32) throw new Error('APP_SECRET must contain at least 32 characters');
    return env;
  }
  await q("insert into settings(key, value) values('app_secret', $1) on conflict do nothing", [rand(32)]);
  return (await q("select value from settings where key = 'app_secret'"))[0].value;
};

const clientIp = req => {
  const sock = req.socket.remoteAddress || '';
  if (!hops) return sock;
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return parts[parts.length - hops] || sock;
};

const isHttps = req => Boolean(req.socket.encrypted) || process.env.COOKIE_SECURE === 'true' || (hops > 0 && req.headers['x-forwarded-proto'] === 'https');

const cookieOf = (req, name) => {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
};

const sessionHeader = (req, value, maxAge) => ({
  'set-cookie': `c11_session=${encodeURIComponent(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`
});

const openSession = async (req, id) => {
  const [a] = await q('select session_version from admins where id = $1', [id]);
  return sessionHeader(req, sign(appSecret, { id, sv: a.session_version, exp: Date.now() + SESSION_MS }), SESSION_MS / 1000);
};

const authenticate = async req => {
  const p = unsign(appSecret, cookieOf(req, 'c11_session'));
  if (!p) return null;
  const [a] = await q('select id from admins where id = $1 and session_version = $2', [p.id, p.sv]);
  return a ? a.id : null;
};

const csrfOk = req => {
  if (req.headers['x-requested-with'] !== '11captcha') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
};

const securityHeaders = (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('cross-origin-opener-policy', 'same-origin');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('content-security-policy', "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if (isHttps(req)) res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains');
};

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};

const readBody = req =>
  new Promise((ok, ko) => {
    const chunks = [];
    let size = 0;
    req.on('data', d => {
      size += d.length;
      if (size > 65536) {
        ko(new Error('too_large'));
        req.destroy();
      } else chunks.push(d);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      if (!raw) return ok({});
      try {
        const data = (req.headers['content-type'] || '').includes('urlencoded') ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
        ok(data && typeof data === 'object' && !Array.isArray(data) ? data : {});
      } catch {
        ko(new Error('bad_json'));
      }
    });
    req.on('error', ko);
  });

const event = (siteId, kind) => q('insert into events(site_id, kind) values($1, $2)', [siteId, kind]);
const cleanDomain = d => {
  const v = String(d || '').trim().toLowerCase();
  return v === '*' ? v : v.replace(/^https?:\/\//, '').replace(/[\/:?#].*$/, '');
};
const localeCodes = async () => (await readdir(path.join(root, 'locales'))).filter(f => /^[a-z]{2,3}\.json$/.test(f)).map(f => f.slice(0, -5)).sort();

const parseSettings = (b, base, langs) => {
  const v = {
    name: b.name !== undefined ? String(b.name).trim().slice(0, 80) : base.name,
    domain: b.domain !== undefined ? cleanDomain(b.domain) : base.domain,
    type: b.type ?? base.type,
    difficulty: b.difficulty !== undefined ? Number(b.difficulty) : base.difficulty,
    lang: b.lang ?? base.lang,
    theme: b.theme ?? base.theme,
    allow_localhost: b.allow_localhost ?? base.allow_localhost,
    adaptive: b.adaptive ?? base.adaptive,
    block_automation: b.block_automation ?? base.block_automation,
    token_ttl: b.token_ttl !== undefined ? Number(b.token_ttl) : base.token_ttl,
    protection: b.protection ?? base.protection,
    rate_limit: b.rate_limit !== undefined ? Number(b.rate_limit) : base.rate_limit
  };
  const ok =
    v.name &&
    /^(\*|[a-z0-9]([a-z0-9.-]*[a-z0-9])?)$/.test(v.domain) &&
    siteTypes.includes(v.type) &&
    Number.isInteger(v.difficulty) && v.difficulty >= 1 && v.difficulty <= 6 &&
    langs.includes(v.lang) &&
    themes.includes(v.theme) &&
    typeof v.allow_localhost === 'boolean' &&
    typeof v.adaptive === 'boolean' &&
    typeof v.block_automation === 'boolean' &&
    Number.isInteger(v.token_ttl) && v.token_ttl >= 30 && v.token_ttl <= 3600 &&
    ['standard', 'strict'].includes(v.protection) &&
    Number.isInteger(v.rate_limit) && v.rate_limit >= 30 && v.rate_limit <= 100000;
  return ok ? v : null;
};

const routes = [];
const on = (method, pattern, handler, mode = 'public') => routes.push({ method, re: new RegExp('^' + pattern + '$'), handler, mode });

on('GET', '/health', async () => {
  await q('select 1');
  return [200, { status: 'ok', version }];
});

on('GET', '/api/locales', async () => {
  const out = [];
  for (const code of await localeCodes()) {
    const dict = JSON.parse(await readFile(path.join(root, 'locales', code + '.json'), 'utf8'));
    out.push({ code, name: dict._name || code });
  }
  return [200, { locales: out }];
});

on('GET', '/api/config', async ({ url }) => {
  const [s] = await q('select type, lang, theme from sites where site_key = $1', [url.searchParams.get('siteKey') || '']);
  return s ? [200, s] : [404, { error: 'unknown_site' }];
});

const blockCache = new Map();

const rulesOf = async siteId => {
  const hit = blockCache.get(siteId);
  if (hit && Date.now() - hit.at < 30000) return hit.rules;
  const rules = (await q('select rule from blocked_ips where site_id = $1', [siteId])).map(r => r.rule);
  blockCache.set(siteId, { at: Date.now(), rules });
  return rules;
};

const noteBlocked = siteId => (limited('e:' + siteId, 20, 1000) ? null : event(siteId, 'blocked'));

const gate = async (site, req, ip) => {
  if (!originAllowed(site, req.headers.origin || req.headers.referer, req.headers.host)) {
    await noteBlocked(site.id);
    return [403, { error: 'origin_not_allowed' }];
  }
  if ((await rulesOf(site.id)).some(rule => ipMatch(ip, rule))) {
    await noteBlocked(site.id);
    return [403, { error: 'blocked' }];
  }
  const wait = banLeft(ip + ':' + site.id);
  if (wait > 0) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }, { 'retry-after': String(Math.ceil(wait / 1000)) }];
  }
  if (limited('i:' + ip + ':' + site.id, 60, 60000)) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }];
  }
  if (limited('g:' + site.id, site.rate_limit, 60000)) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }];
  }
  return null;
};

on('POST', '/api/challenge', async ({ body, req, ip }) => {
  const [site] = await q('select * from sites where site_key = $1', [String(body.siteKey || '')]);
  if (!site) return [404, { error: 'unknown_site' }];
  const refused = await gate(site, req, ip);
  if (refused) return refused;
  const key = ip + ':' + site.id;
  const ipHash = hmac(appSecret, ip);
  const [{ n }] = await q('select count(*)::int n from challenges where site_id = $1 and ip_hash = $2', [site.id, ipHash]);
  if (limited('c:' + key, 30, 60000) || n >= 15) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }];
  }
  const made = generate(site, site.adaptive ? penalty(key) : 0);
  const id = rand(16);
  await q('insert into challenges(id, site_id, type, data, expires, created, ip_hash) values($1, $2, $3, $4, $5, $6, $7)', [id, site.id, made.type, made.secret, Date.now() + 120000, Date.now(), ipHash]);
  await event(site.id, 'challenge');
  return [200, { id, type: made.type, lang: site.lang, theme: site.theme, ...made.public }];
});

on('POST', '/api/solve', async ({ body, req, ip }) => {
  const [c] = await q('delete from challenges where id = $1 returning *', [String(body.id || '')]);
  const now = Date.now();
  if (!c || Number(c.expires) < now) return [400, { error: 'expired' }];
  const [site] = await q('select * from sites where id = $1', [c.site_id]);
  const refused = await gate(site, req, ip);
  if (refused) return refused;
  const key = ip + ':' + site.id;
  if (limited('s:' + key, 20, 60000)) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }];
  }
  const mod = types[c.type];
  if (!mod) return [400, { error: 'expired' }];
  const sg = body.signals && typeof body.signals === 'object' ? body.signals : {};
  const verdict = evaluate({ sg, headers: req.headers, site, type: c.type, elapsed: now - Number(c.created), minMs: mod.minMs });
  if (verdict.blocked) {
    await noteBlocked(site.id);
    strike(key);
    return [400, { error: 'wrong' }];
  }
  if (!mod.check(c.data, body.answer)) {
    await event(site.id, 'fail');
    strike(key);
    return [400, { error: 'wrong' }];
  }
  if (limited('t:' + key, 10, 60000)) {
    await noteBlocked(site.id);
    return [429, { error: 'rate_limited' }];
  }
  const origin = req.headers.origin || req.headers.referer;
  const token = rand(24);
  await q('insert into tokens(id, site_id, expires, ip_hash, host, created) values($1, $2, $3, $4, $5, $6)', [sha256(token), site.id, now + site.token_ttl * 1000, hmac(appSecret, ip), hostOf(origin), now]);
  await event(site.id, 'solve');
  return [200, { token, expires_in: site.token_ttl }];
});

on('POST', '/api/siteverify', async ({ body, ip }) => {
  const secret = String(body.secret || '');
  const token = String(body.response || body.token || '');
  if (!secret) return [400, { success: false, 'error-codes': ['missing-input-secret'] }];
  if (!token) return [400, { success: false, 'error-codes': ['missing-input-response'] }];
  if (limited('v:' + ip, 300, 60000)) return [429, { success: false, 'error-codes': ['rate-limited'] }];
  const [site] = await q('select id from sites where secret_hash = $1', [sha256(secret)]);
  if (!site) return [401, { success: false, 'error-codes': ['invalid-input-secret'] }];
  const [t] = await q('update tokens set used = true where id = $1 and site_id = $2 and used = false and expires > $3 returning host, created, ip_hash', [sha256(token), site.id, Date.now()]);
  if (!t) {
    await event(site.id, 'reject');
    return [200, { success: false, 'error-codes': ['invalid-input-response'] }];
  }
  if (body.remoteip && t.ip_hash && hmac(appSecret, String(body.remoteip)) !== t.ip_hash) {
    await event(site.id, 'reject');
    return [200, { success: false, 'error-codes': ['remoteip-mismatch'] }];
  }
  await event(site.id, 'verify');
  return [200, { success: true, challenge_ts: new Date(Number(t.created)).toISOString(), hostname: t.host }];
});

on('POST', '/api/auth/register', async ({ body, req, ip }) => {
  if (limited('r:' + ip, 10, 600000)) return [429, { error: 'rate_limited' }];
  const [{ n }] = await q('select count(*)::int n from admins');
  if (n > 0 && process.env.ALLOW_REGISTER !== 'true') return [403, { error: 'registration_closed' }];
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return [400, { error: 'invalid_email' }];
  if (password.length < 8 || password.length > 200 || password.toLowerCase() === email) return [400, { error: 'weak_password' }];
  const { salt, hash } = await hashPassword(password);
  try {
    const [a] = await q('insert into admins(email, salt, hash) values($1, $2, $3) returning id', [email, salt, hash]);
    return [200, { ok: true }, await openSession(req, a.id)];
  } catch {
    return [409, { error: 'email_taken' }];
  }
}, 'csrf');

on('POST', '/api/auth/login', async ({ body, req, ip }) => {
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  if (limited('l:' + ip, 10, 60000) || limited('le:' + email, 8, 900000)) return [429, { error: 'rate_limited' }];
  const [a] = await q('select id, salt, hash from admins where email = $1', [email]);
  const password = String(body.password || '').slice(0, 200);
  if (!a) {
    await verifyPassword(password, dummy.salt, dummy.hash);
    return [401, { error: 'invalid_credentials' }];
  }
  if (!(await verifyPassword(password, a.salt, a.hash))) return [401, { error: 'invalid_credentials' }];
  return [200, { ok: true }, await openSession(req, a.id)];
}, 'csrf');

on('POST', '/api/auth/logout', async ({ req }) => [200, { ok: true }, sessionHeader(req, '', 0)], 'csrf');

on('POST', '/api/auth/logout-all', async ({ admin, req }) => {
  await q('update admins set session_version = session_version + 1 where id = $1', [admin]);
  return [200, { ok: true }, sessionHeader(req, '', 0)];
}, 'admin');

on('POST', '/api/auth/password', async ({ admin, body, req }) => {
  const [a] = await q('select salt, hash from admins where id = $1', [admin]);
  if (!(await verifyPassword(String(body.current || '').slice(0, 200), a.salt, a.hash))) return [401, { error: 'invalid_credentials' }];
  const next = String(body.next || '');
  if (next.length < 8 || next.length > 200) return [400, { error: 'weak_password' }];
  const { salt, hash } = await hashPassword(next);
  await q('update admins set salt = $1, hash = $2, session_version = session_version + 1 where id = $3', [salt, hash, admin]);
  return [200, { ok: true }, await openSession(req, admin)];
}, 'admin');

on('GET', '/api/me', async ({ admin }) => {
  const [a] = await q('select email, created from admins where id = $1', [admin]);
  const [{ n }] = await q('select count(*)::int n from sites where admin_id = $1', [admin]);
  return [200, { email: a.email, created: a.created, sites: n }];
}, 'admin');

on('GET', '/api/sites', async ({ admin }) => [200, { sites: await q(`select ${SITE_COLS} from sites where admin_id = $1 order by id`, [admin]) }], 'admin');

on('GET', '/api/sites/(\\d+)', async ({ admin, params }) => {
  const [s] = await q(`select ${SITE_COLS} from sites where id = $1 and admin_id = $2`, [params[0], admin]);
  return s ? [200, { site: s }] : [404, { error: 'not_found' }];
}, 'admin');

on('POST', '/api/sites', async ({ admin, body }) => {
  const v = parseSettings(body, DEFAULTS, await localeCodes());
  if (!v) return [400, { error: 'invalid_site' }];
  const k = newKeys();
  const [s] = await q(
    `insert into sites(admin_id, name, domain, site_key, secret_hash, secret_hint, type, difficulty, lang, theme, allow_localhost, adaptive, block_automation, token_ttl, protection, rate_limit)
     values($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) returning ${SITE_COLS}`,
    [admin, v.name, v.domain, k.siteKey, sha256(k.secretKey), k.secretKey.slice(-4), v.type, v.difficulty, v.lang, v.theme, v.allow_localhost, v.adaptive, v.block_automation, v.token_ttl, v.protection, v.rate_limit]
  );
  return [201, { site: s, secret_key: k.secretKey }];
}, 'admin');

on('PUT', '/api/sites/(\\d+)', async ({ admin, body, params }) => {
  const [s] = await q('select * from sites where id = $1 and admin_id = $2', [params[0], admin]);
  if (!s) return [404, { error: 'not_found' }];
  const v = parseSettings(body, s, await localeCodes());
  if (!v) return [400, { error: 'invalid_settings' }];
  const [u] = await q(
    `update sites set name=$1, domain=$2, type=$3, difficulty=$4, lang=$5, theme=$6, allow_localhost=$7, adaptive=$8, block_automation=$9, token_ttl=$10, protection=$11, rate_limit=$12 where id=$13 returning ${SITE_COLS}`,
    [v.name, v.domain, v.type, v.difficulty, v.lang, v.theme, v.allow_localhost, v.adaptive, v.block_automation, v.token_ttl, v.protection, v.rate_limit, s.id]
  );
  return [200, { site: u }];
}, 'admin');

on('POST', '/api/sites/(\\d+)/rotate', async ({ admin, params }) => {
  const k = newKeys();
  const [s] = await q(`update sites set site_key = $1, secret_hash = $2, secret_hint = $3 where id = $4 and admin_id = $5 returning ${SITE_COLS}`, [k.siteKey, sha256(k.secretKey), k.secretKey.slice(-4), params[0], admin]);
  return s ? [200, { site: s, secret_key: k.secretKey }] : [404, { error: 'not_found' }];
}, 'admin');

on('DELETE', '/api/sites/(\\d+)', async ({ admin, params }) => {
  const r = await q('delete from sites where id = $1 and admin_id = $2 returning id', [params[0], admin]);
  return r.length ? [200, { ok: true }] : [404, { error: 'not_found' }];
}, 'admin');

const ownedSite = async (admin, id) => (await q('select id from sites where id = $1 and admin_id = $2', [id, admin]))[0];

on('GET', '/api/sites/(\\d+)/blocklist', async ({ admin, params }) => {
  if (!(await ownedSite(admin, params[0]))) return [404, { error: 'not_found' }];
  return [200, { rules: await q('select id, rule, note, created from blocked_ips where site_id = $1 order by id desc', [params[0]]) }];
}, 'admin');

on('POST', '/api/sites/(\\d+)/blocklist', async ({ admin, params, body }) => {
  if (!(await ownedSite(admin, params[0]))) return [404, { error: 'not_found' }];
  const rule = parseRule(body.rule);
  if (!rule) return [400, { error: 'invalid_rule' }];
  const [{ n }] = await q('select count(*)::int n from blocked_ips where site_id = $1', [params[0]]);
  if (n >= 500) return [400, { error: 'limit_reached' }];
  const [r] = await q('insert into blocked_ips(site_id, rule, note) values($1, $2, $3) on conflict do nothing returning id, rule, note, created', [params[0], rule, String(body.note || '').slice(0, 120)]);
  blockCache.delete(Number(params[0]));
  return [201, { rule: r || null }];
}, 'admin');

on('DELETE', '/api/sites/(\\d+)/blocklist/(\\d+)', async ({ admin, params }) => {
  if (!(await ownedSite(admin, params[0]))) return [404, { error: 'not_found' }];
  await q('delete from blocked_ips where id = $1 and site_id = $2', [params[1], params[0]]);
  blockCache.delete(Number(params[0]));
  return [200, { ok: true }];
}, 'admin');

const statsQuery = async (admin, siteId, days) =>
  q(
    `select to_char(date_trunc('day', ts), 'YYYY-MM-DD') as day, kind, count(*)::int as n
     from events
     where site_id in (select id from sites where admin_id = $1 and ($3::int is null or id = $3::int))
       and ts > now() - make_interval(days => $2::int)
     group by 1, 2 order by 1`,
    [admin, days, siteId]
  );

const daysOf = url => Math.min(Math.max(Number(url.searchParams.get('days')) || 14, 1), 365);

on('GET', '/api/stats', async ({ admin, url }) => {
  const site = url.searchParams.get('site');
  const id = site && site !== 'all' ? Number(site) : null;
  if (id !== null && !Number.isInteger(id)) return [400, { error: 'invalid_site' }];
  return [200, { rows: await statsQuery(admin, id, daysOf(url)) }];
}, 'admin');

on('GET', '/api/sites/(\\d+)/stats', async ({ admin, url, params }) => [200, { rows: await statsQuery(admin, Number(params[0]), daysOf(url)) }], 'admin');

on('GET', '/api/system/info', async () => {
  const m = await migrationStatus();
  return [200, {
    version,
    node: process.version,
    host: os.hostname(),
    uptime: Math.floor((Date.now() - started) / 1000),
    registration: process.env.ALLOW_REGISTER === 'true',
    migrations: m.applied,
    pending_migrations: m.pending,
    backup: { interval_hours: backupHours, keep: backupKeep }
  }];
}, 'admin');

on('GET', '/api/system/backups', async () => [200, { backups: await listBackups() }], 'owner');

on('POST', '/api/system/backups', async ({ body }) => {
  const b = await createBackup({ events: body.events !== false });
  await pruneBackups(backupKeep);
  return [201, { backup: b }];
}, 'owner');

on('GET', '/api/system/backups/([^/]+)', async ({ res, params }) => {
  const file = backupPath(params[0]);
  if (!file) return [404, { error: 'not_found' }];
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${params[0]}"`, 'cache-control': 'no-store' });
    res.end(data);
    return null;
  } catch {
    return [404, { error: 'not_found' }];
  }
}, 'owner');

on('DELETE', '/api/system/backups/([^/]+)', async ({ params }) => ((await deleteBackup(params[0])) ? [200, { ok: true }] : [404, { error: 'not_found' }]), 'owner');

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' };
const publicApi = new Set(['/api/challenge', '/api/solve', '/api/siteverify', '/api/config', '/api/locales']);

const server = http.createServer(async (req, res) => {
  try {
    securityHeaders(req, res);
    const url = new URL(req.url, 'http://local');
    const ip = clientIp(req);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/widget.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300', 'cross-origin-resource-policy': 'cross-origin', 'access-control-allow-origin': '*' });
      return res.end(await readFile(path.join(root, 'packages/widget/widget.js')));
    }
    const loc = req.method === 'GET' && url.pathname.match(/^\/locales\/([a-z]{2,3})\.json$/);
    if (loc) {
      try {
        const data = await readFile(path.join(root, 'locales', loc[1] + '.json'));
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300', 'cross-origin-resource-policy': 'cross-origin', 'access-control-allow-origin': '*' });
        return res.end(data);
      } catch {
        return json(res, 404, { error: 'not_found' });
      }
    }
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      let admin = null;
      if (r.mode !== 'public') {
        if (limited('a:' + ip, 600, 60000)) return json(res, 429, { error: 'rate_limited' });
        if (req.method !== 'GET' && !csrfOk(req)) return json(res, 403, { error: 'forbidden' });
      }
      if (r.mode === 'admin' || r.mode === 'owner') {
        admin = await authenticate(req);
        if (!admin) return json(res, 401, { error: 'unauthorized' });
      }
      if (r.mode === 'owner') {
        const [{ first }] = await q('select min(id) as first from admins');
        if (String(first) !== String(admin)) return json(res, 403, { error: 'forbidden' });
      }
      const body = req.method === 'GET' || req.method === 'DELETE' ? {} : await readBody(req);
      const out = await r.handler({ req, res, url, ip, body, params: m.slice(1), admin });
      if (!out) return;
      return json(res, out[0], out[1], { ...(publicApi.has(url.pathname) ? cors : {}), ...(out[2] || {}) });
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not_found' });
    if (req.method === 'GET') return serveDashboard(res, url.pathname, dist);
    json(res, 405, { error: 'method_not_allowed' });
  } catch (e) {
    const known = e.message === 'bad_json' || e.message === 'too_large';
    if (!known) console.error(e);
    if (!res.headersSent) json(res, known ? 400 : 500, { error: known ? e.message : 'server_error' });
  }
});

server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;

const applied = await migrate();
if (applied.length) console.log('Applied migrations: ' + applied.join(', '));
appSecret = await loadSecret();
dummy = await hashPassword('11captcha-dummy', 'dummy-salt');

const retention = Number(process.env.EVENT_RETENTION_DAYS) || 365;
setInterval(() => {
  q('delete from challenges where expires < $1', [Date.now()]).catch(() => {});
  q('delete from tokens where expires < $1', [Date.now() - 3600000]).catch(() => {});
  q('delete from events where ts < now() - make_interval(days => $1::int)', [retention]).catch(() => {});
}, 60000).unref();

if (backupHours > 0) {
  setInterval(async () => {
    try {
      const list = await listBackups();
      if (!list.length || Date.now() - Date.parse(list[0].created) > backupHours * 3600000) {
        await createBackup({ events: true });
        await pruneBackups(backupKeep);
      }
    } catch (e) {
      console.error('Automatic backup failed: ' + e.message);
    }
  }, 600000).unref();
}

server.listen(port, () => console.log(`11Captcha ${version} listening on :${port}`));

const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
