import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);

export const rand = n => crypto.randomBytes(n).toString('hex');
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
export const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest('hex');

export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const newKeys = () => ({
  siteKey: '11c_pk_' + rand(16),
  secretKey: '11c_sk_' + rand(32)
});

export const hashPassword = async (password, salt = rand(16)) => ({
  salt,
  hash: (await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 })).toString('hex')
});

export const verifyPassword = async (password, salt, hash) =>
  safeEqual((await hashPassword(password, salt)).hash, hash);

export const sign = (secret, payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return body + '.' + hmac(secret, body);
};

export const unsign = (secret, token) => {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(hmac(secret, body), sig)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp && data.exp < Date.now() ? null : data;
  } catch {
    return null;
  }
};
