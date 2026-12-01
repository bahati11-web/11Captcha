import * as math from './math.js';
import * as pow from './pow.js';
import * as invisible from './invisible.js';

export const types = { math, pow, invisible };
export const siteTypes = ['math', 'pow', 'invisible', 'random'];

const pool = ['math', 'pow'];

export const pickType = type => (type === 'random' ? pool[Math.floor(Math.random() * pool.length)] : type);

export const generate = (site, penalty = 0) => {
  const type = pickType(site.type);
  const work = type === 'pow' || type === 'invisible';
  const strict = site.protection === 'strict' ? 1 : 0;
  const level = Math.min(6, site.difficulty + strict + (work ? penalty : 0));
  const made = types[type].create(level);
  return { type, minMs: types[type].minMs, public: made.public, secret: made.secret };
};
