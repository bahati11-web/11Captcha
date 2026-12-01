import { describe, it, expect } from 'vitest';
import { sign, unsign, hashPassword, verifyPassword, newKeys, sha256 } from '../packages/core/index.js';

describe('core', () => {
  it('signs and verifies tokens', () => {
    const t = sign('s', { id: 1, exp: Date.now() + 1000 });
    expect(unsign('s', t).id).toBe(1);
    expect(unsign('x', t)).toBeNull();
    expect(unsign('s', t + 'a')).toBeNull();
  });

  it('rejects expired tokens', () => {
    expect(unsign('s', sign('s', { id: 1, exp: Date.now() - 1 }))).toBeNull();
  });

  it('verifies passwords without blocking', async () => {
    const a = await hashPassword('secret123');
    expect(await verifyPassword('secret123', a.salt, a.hash)).toBe(true);
    expect(await verifyPassword('other', a.salt, a.hash)).toBe(false);
  });

  it('generates distinct keys', () => {
    const a = newKeys();
    expect(a.siteKey).not.toBe(newKeys().siteKey);
    expect(a.secretKey.startsWith('11c_sk_')).toBe(true);
    expect(sha256(a.secretKey)).toHaveLength(64);
  });
});
