import net from 'node:net';

const hits = new Map();
const fails = new Map();
const bans = new Map();
const FAIL_WINDOW = 900000;

export const limited = (key, max, windowMs) => {
  const now = Date.now();
  const list = (hits.get(key) || []).filter(t => now - t < windowMs);
  const over = list.length >= max;
  if (!over) list.push(now);
  hits.set(key, list);
  return over;
};

const recent = key => {
  const now = Date.now();
  return (fails.get(key) || []).filter(t => now - t < FAIL_WINDOW);
};

export const failCount = key => recent(key).length;

export const penalty = key => {
  const n = failCount(key);
  return n >= 8 ? 2 : n >= 3 ? 1 : 0;
};

export const banLeft = key => {
  const until = bans.get(key);
  return until && until > Date.now() ? until - Date.now() : 0;
};

export const strike = key => {
  const list = recent(key);
  list.push(Date.now());
  fails.set(key, list);
  const n = list.length;
  const ms = n >= 40 ? 21600000 : n >= 20 ? 1800000 : n >= 10 ? 300000 : 0;
  if (ms && banLeft(key) < ms / 2) bans.set(key, Date.now() + ms);
};

setInterval(() => {
  const now = Date.now();
  for (const [key, list] of hits) if (!list.some(t => now - t < 600000)) hits.delete(key);
  for (const [key, list] of fails) if (!list.some(t => now - t < FAIL_WINDOW)) fails.delete(key);
  for (const [key, until] of bans) if (until < now) bans.delete(key);
}, 60000).unref();

export const hostOf = value => {
  try {
    return new URL(value).hostname;
  } catch {
    return '';
  }
};

export const originAllowed = (site, origin, ownHost) => {
  if (site.domain === '*') return true;
  if (!origin) return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (ownHost && url.host === ownHost) return true;
  const host = url.hostname;
  if (host === site.domain || host.endsWith('.' + site.domain)) return true;
  return Boolean(site.allow_localhost) && (host === 'localhost' || host === '127.0.0.1' || host === '[::1]');
};

const plain = ip => String(ip || '').trim().toLowerCase().replace(/^::ffff:/, '');
const toInt = ip => ip.split('.').reduce((acc, n) => ((acc << 8) | Number(n)) >>> 0, 0);

export const parseRule = input => {
  const value = plain(input);
  if (net.isIPv4(value) || net.isIPv6(value)) return value;
  const m = value.match(/^([0-9.]+)\/(\d{1,2})$/);
  if (m && net.isIPv4(m[1]) && Number(m[2]) <= 32) return `${m[1]}/${m[2]}`;
  return null;
};

export const ipMatch = (ip, rule) => {
  const addr = plain(ip);
  if (!rule.includes('/')) return addr === plain(rule);
  if (!net.isIPv4(addr)) return false;
  const [base, bits] = rule.split('/');
  const mask = Number(bits) === 0 ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
  return (toInt(addr) & mask) === (toInt(base) & mask);
};
