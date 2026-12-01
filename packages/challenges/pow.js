import { rand, sha256 } from '../core/index.js';

export const minMs = 0;

export const create = level => {
  const d = Math.min(Math.max(Number(level) || 4, 1), 6);
  const salt = rand(12);
  return { public: { salt, difficulty: d }, secret: { salt, difficulty: d } };
};

export const check = (secret, nonce) =>
  /^\d{1,12}$/.test(String(nonce)) && sha256(secret.salt + String(nonce)).startsWith('0'.repeat(secret.difficulty));
