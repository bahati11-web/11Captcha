import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { verify, verifyDetailed, createClient } from '../packages/sdk-server/index.js';
import * as browser from '../packages/sdk-browser/index.js';

const reply = (data, ok = true) => async () => ({ ok, json: async () => data });
const base = { server: 'https://captcha.test/', secret: 'secret' };

describe('server SDK', () => {
  it('returns true for a valid token', async () => {
    expect(await verify({ ...base, token: 't', fetch: reply({ success: true, hostname: 'a.com' }) })).toBe(true);
  });

  it('sends the secret and token to the verification endpoint', async () => {
    let seen;
    await verify({ ...base, token: 'tok', remoteip: '1.2.3.4', fetch: async (url, init) => { seen = { url, body: JSON.parse(init.body) }; return { json: async () => ({ success: true }) }; } });
    expect(seen.url).toBe('https://captcha.test/api/siteverify');
    expect(seen.body.response).toBe('tok');
    expect(seen.body.secret).toBe('secret');
    expect(seen.body.remoteip).toBe('1.2.3.4');
  });

  it('rejects a missing token without calling the server', async () => {
    const r = await verifyDetailed({ ...base, token: undefined, fetch: () => { throw new Error('called'); } });
    expect(r.success).toBe(false);
    expect(r['error-codes']).toContain('missing-input-response');
  });

  it('checks the expected hostname', async () => {
    const fetch = reply({ success: true, hostname: 'a.com' });
    expect(await verify({ ...base, token: 't', expectedHostname: 'a.com', fetch })).toBe(true);
    const r = await verifyDetailed({ ...base, token: 't', expectedHostname: 'b.com', fetch });
    expect(r.success).toBe(false);
    expect(r['error-codes']).toContain('hostname-mismatch');
  });

  it('fails closed when the server cannot be reached', async () => {
    const r = await verifyDetailed({ ...base, token: 't', fetch: async () => { throw new Error('down'); } });
    expect(r.success).toBe(false);
    expect(r['error-codes']).toContain('network-error');
  });

  it('creates a client with defaults', async () => {
    const c = createClient({ ...base, fetch: reply({ success: true }) });
    expect(await c.verify('t')).toBe(true);
  });
});

describe('browser SDK', () => {
  it('exposes the widget loader only', () => {
    expect(Object.keys(browser).sort()).toEqual(['default', 'load', 'render']);
  });

  it('never touches secrets or the verification endpoint', () => {
    const src = readFileSync(new URL('../packages/sdk-browser/index.js', import.meta.url), 'utf8');
    expect(/secret|siteverify/i.test(src)).toBe(false);
  });
});
