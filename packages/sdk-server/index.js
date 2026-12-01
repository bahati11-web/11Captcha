if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  throw new Error('@11captcha/server must only run on a server: it handles your secret key');
}

const clean = s => String(s).replace(/\/+$/, '');
const fail = code => ({ success: false, 'error-codes': [code] });

export const verifyDetailed = async ({ server, secret, token, remoteip, expectedHostname, timeout = 5000, fetch: doFetch = globalThis.fetch }) => {
  if (!server || !secret) throw new TypeError('server and secret are required');
  if (!token || typeof token !== 'string') return fail('missing-input-response');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await doFetch(clean(server) + '/api/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip }),
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (data.success !== true) return { ...fail('invalid-input-response'), ...data, success: false };
    if (expectedHostname && data.hostname !== expectedHostname) return { ...data, success: false, 'error-codes': ['hostname-mismatch'] };
    return data;
  } catch {
    return fail('network-error');
  } finally {
    clearTimeout(timer);
  }
};

export const verify = async options => (await verifyDetailed(options)).success;

export const createClient = defaults => ({
  verifyDetailed: (token, extra = {}) => verifyDetailed({ ...defaults, ...extra, token }),
  verify: async (token, extra = {}) => (await verifyDetailed({ ...defaults, ...extra, token })).success
});

export const middleware = ({ server, secret, field = 'c11-token', header = 'x-captcha-token', remoteip = false, expectedHostname, onFail } = {}) => async (req, res, next) => {
  const token = (req.body && req.body[field]) || req.headers[header];
  const result = await verifyDetailed({ server, secret, token, remoteip: remoteip ? req.ip : undefined, expectedHostname });
  if (result.success) {
    req.captcha = result;
    return next();
  }
  if (onFail) return onFail(req, res, result);
  res.status(400).json({ error: 'captcha_failed', 'error-codes': result['error-codes'] });
};

const tokenFromRequest = async (request, field, header) => {
  const direct = request.headers.get(header);
  if (direct) return direct;
  const type = request.headers.get('content-type') || '';
  try {
    const copy = request.clone();
    if (type.includes('json')) return (await copy.json())[field];
    if (type.includes('form')) return (await copy.formData()).get(field);
  } catch {
    return undefined;
  }
  return undefined;
};

export const protect = ({ server, secret, field = 'c11-token', header = 'x-captcha-token', remoteip, expectedHostname } = {}, handler) => async (request, ...rest) => {
  const token = await tokenFromRequest(request, field, header);
  const result = await verifyDetailed({ server, secret, token: typeof token === 'string' ? token : undefined, remoteip: remoteip ? remoteip(request) : undefined, expectedHostname });
  if (!result.success) {
    return new Response(JSON.stringify({ error: 'captcha_failed', 'error-codes': result['error-codes'] }), { status: 400, headers: { 'content-type': 'application/json' } });
  }
  return handler(request, ...rest);
};

export default { verify, verifyDetailed, createClient, middleware, protect };
