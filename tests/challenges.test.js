import { describe, it, expect } from 'vitest';
import { sha256 } from '../packages/core/index.js';
import { types, siteTypes, generate } from '../packages/challenges/index.js';
import * as math from '../packages/challenges/math.js';
import * as pow from '../packages/challenges/pow.js';

const solve = (salt, d) => {
  let n = 0;
  while (!sha256(salt + n).startsWith('0'.repeat(d))) n++;
  return n;
};

describe('challenges', () => {
  it('offers no image challenge', () => {
    expect(siteTypes).not.toContain('image');
    expect(types.image).toBeUndefined();
  });

  it('math accepts the right answer only', () => {
    const c = math.create(4);
    expect(math.check(c.secret, c.secret.answer)).toBe(true);
    expect(math.check(c.secret, '99999')).toBe(false);
    expect(math.check(c.secret, 'abc')).toBe(false);
  });

  it('math level 5 builds two-step expressions with a non-negative result', () => {
    for (let i = 0; i < 50; i++) {
      const c = math.create(5);
      expect(c.public.question.split(' ')).toHaveLength(5);
      expect(Number(c.secret.answer)).toBeGreaterThanOrEqual(0);
    }
  });

  it('pow accepts a valid nonce and rejects others', () => {
    const c = pow.create(2);
    expect(pow.check(c.secret, solve(c.secret.salt, 2))).toBe(true);
    expect(pow.check(c.secret, 'abc')).toBe(false);
  });

  it('invisible is silent proof of work', () => {
    const c = types.invisible.create(2);
    expect(c.public.silent).toBe(true);
    expect(types.invisible.check(c.secret, solve(c.secret.salt, 2))).toBe(true);
  });

  it('generate raises work difficulty under penalty only', () => {
    expect(generate({ type: 'pow', difficulty: 3 }, 2).public.difficulty).toBe(5);
    expect(generate({ type: 'pow', difficulty: 6 }, 2).public.difficulty).toBe(6);
    expect(generate({ type: 'math', difficulty: 3 }, 2).public.question).toBeTruthy();
  });

  it('strict protection adds one level', () => {
    expect(generate({ type: 'pow', difficulty: 3, protection: 'strict' }, 0).public.difficulty).toBe(4);
    expect(generate({ type: 'pow', difficulty: 3, protection: 'standard' }, 0).public.difficulty).toBe(3);
  });
});
