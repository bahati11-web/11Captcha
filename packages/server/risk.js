const TOOL_AGENT = /curl\/|wget\/|python-requests|python-urllib|aiohttp|httpx|httpclient|scrapy|go-http-client|java\/|okhttp|libwww|node-fetch|undici|axios|postmanruntime/i;
const AUTOMATION_AGENT = /headless|phantomjs|selenium|puppeteer|playwright|webdriver/i;

export const THRESHOLD = { standard: 100, strict: 50 };

export const evaluate = ({ sg, headers, site, type, elapsed, minMs = 0 }) => {
  const reasons = [];
  let score = 0;
  const add = (points, why) => {
    score += points;
    reasons.push(why);
  };
  const ua = String(headers['user-agent'] || '');
  if (String(sg.hp || '') !== '') add(100, 'honeypot');
  if (sg.tr === false) add(100, 'synthetic_event');
  if (site.block_automation && sg.wd === true) add(100, 'webdriver');
  if (!ua) add(60, 'no_user_agent');
  else if (TOOL_AGENT.test(ua)) add(100, 'tool_user_agent');
  else if (site.block_automation && AUTOMATION_AGENT.test(ua)) add(100, 'automation_user_agent');
  if (!headers['accept-language']) add(20, 'no_language_header');
  if (!headers['sec-fetch-site']) add(25, 'no_fetch_metadata');
  else if (headers['sec-fetch-mode'] !== 'cors') add(40, 'bad_fetch_mode');
  if (sg.lg === 0) add(20, 'no_languages');
  if (sg.sw === 0 || sg.ow === 0) add(30, 'no_screen');
  const interactive = type === 'math' || type === 'pow';
  if (interactive && !(sg.p > 0)) add(25, 'no_interaction');
  else if (interactive && sg.p >= 5 && sg.pe <= 1) add(20, 'linear_pointer');
  if (elapsed < minMs) add(100, 'solved_too_fast');
  if (typeof sg.t !== 'number' || sg.t + 500 < elapsed) add(50, 'inconsistent_timing');
  else if (interactive && sg.t < 700) add(40, 'too_fast');
  const limit = THRESHOLD[site.protection] || THRESHOLD.standard;
  return { score, reasons, blocked: score >= limit };
};
