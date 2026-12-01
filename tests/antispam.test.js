import { describe, it, expect } from 'vitest';
import { originAllowed, limited, strike, penalty, banLeft, failCount, parseRule, ipMatch } from '../packages/server/antispam.js';
import { evaluate } from '../packages/server/risk.js';

const browser = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64)', 'accept-language': 'en', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors' };
const human = { tr: true, wd: false, hp: '', t: 4000, p: 14, pe: 5, lg: 2, sw: 1920, ow: 1280 };
const site = { block_automation: true, protection: 'standard' };
const run = (over = {}, extra = {}) => evaluate({ sg: { ...human, ...over }, headers: { ...browser, ...extra.headers }, site: { ...site, ...extra.site }, type: 'math', elapsed: 3500, minMs: 600 });

describe('origins', () => {
  it('checks origins against the domain', () => {
    const s = { domain: 'example.com', allow_localhost: false };
    expect(originAllowed(s, 'https://www.example.com')).toBe(true);
    expect(originAllowed(s, 'https://evil.com')).toBe(false);
    expect(originAllowed(s, 'https://notexample.com')).toBe(false);
    expect(originAllowed(s, undefined)).toBe(false);
    expect(originAllowed(s, 'http://localhost:3000')).toBe(false);
    expect(originAllowed({ ...s, allow_localhost: true }, 'http://localhost:3000')).toBe(true);
    expect(originAllowed({ domain: '*' }, undefined)).toBe(true);
    expect(originAllowed(s, 'https://panel.test', 'panel.test')).toBe(true);
  });
});

describe('rate limits, penalties and bans', () => {
  it('limits repeated hits', () => {
    let blocked = false;
    for (let i = 0; i < 5; i++) blocked = limited('k', 3, 1000);
    expect(blocked).toBe(true);
  });

  it('raises a penalty from recent failures', () => {
    expect(penalty('p')).toBe(0);
    for (let i = 0; i < 3; i++) strike('p');
    expect(penalty('p')).toBe(1);
    for (let i = 0; i < 5; i++) strike('p');
    expect(penalty('p')).toBe(2);
    expect(failCount('p')).toBe(8);
  });

  it('bans after repeated strikes', () => {
    expect(banLeft('b')).toBe(0);
    for (let i = 0; i < 10; i++) strike('b');
    expect(banLeft('b')).toBeGreaterThan(200000);
  });
});

describe('blocklist rules', () => {
  it('accepts addresses and IPv4 ranges only', () => {
    expect(parseRule('203.0.113.7')).toBe('203.0.113.7');
    expect(parseRule('203.0.113.0/24')).toBe('203.0.113.0/24');
    expect(parseRule('2001:db8::1')).toBe('2001:db8::1');
    expect(parseRule('203.0.113.0/40')).toBeNull();
    expect(parseRule('not an ip')).toBeNull();
  });

  it('matches exact addresses and ranges', () => {
    expect(ipMatch('203.0.113.7', '203.0.113.7')).toBe(true);
    expect(ipMatch('::ffff:203.0.113.7', '203.0.113.7')).toBe(true);
    expect(ipMatch('203.0.113.200', '203.0.113.0/24')).toBe(true);
    expect(ipMatch('203.0.114.1', '203.0.113.0/24')).toBe(false);
    expect(ipMatch('8.8.8.8', '0.0.0.0/0')).toBe(true);
  });
});

describe('risk scoring', () => {
  it('lets a normal browser through', () => {
    const r = run();
    expect(r.score).toBe(0);
    expect(r.blocked).toBe(false);
  });

  it('blocks synthetic events, honeypots and automation', () => {
    expect(run({ tr: false }).blocked).toBe(true);
    expect(run({ hp: 'x' }).blocked).toBe(true);
    expect(run({ wd: true }).blocked).toBe(true);
    expect(run({ wd: true }, { site: { block_automation: false } }).blocked).toBe(false);
  });

  it('blocks scripting tools by user agent', () => {
    expect(run({}, { headers: { 'user-agent': 'python-requests/2.31' } }).blocked).toBe(true);
    expect(run({}, { headers: { 'user-agent': 'curl/8.0' } }).blocked).toBe(true);
    expect(run({}, { headers: { 'user-agent': '' } }).reasons).toContain('no_user_agent');
  });

  it('flags missing browser metadata and timing mismatches', () => {
    const r = run({}, { headers: { 'sec-fetch-site': undefined, 'accept-language': undefined } });
    expect(r.reasons).toContain('no_fetch_metadata');
    expect(r.blocked).toBe(false);
    expect(run({ t: 100 }).reasons).toContain('inconsistent_timing');
  });

  it('is stricter in strict mode', () => {
    const weak = { p: 0 };
    const headers = { 'sec-fetch-site': undefined };
    expect(run(weak, { headers }).blocked).toBe(false);
    expect(run(weak, { headers, site: { protection: 'strict' } }).blocked).toBe(true);
  });

  it('blocks answers faster than the minimum time', () => {
    const r = evaluate({ sg: human, headers: browser, site, type: 'math', elapsed: 100, minMs: 600 });
    expect(r.reasons).toContain('solved_too_fast');
    expect(r.blocked).toBe(true);
  });
});
