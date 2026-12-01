(function (g) {
  'use strict';

  var doc = document;
  var cur = doc.currentScript;
  var origin = cur && cur.src ? new URL(cur.src).origin : '';
  var dicts = {};
  var sheet = null;

  var css = [
    ':host{display:inline-block;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.4}',
    '.box{--bg:#fff;--fg:#1c1e21;--bd:#cfd4da;--ac:#2563eb;--er:#b91c1c;background:var(--bg);color:var(--fg);border:1px solid var(--bd);border-radius:10px;padding:12px 14px;width:300px;max-width:100%;font-size:14px;box-sizing:border-box}',
    '.box.dark{--bg:#1b1d22;--fg:#e8eaed;--bd:#3a3f47;--ac:#7db3ff;--er:#fca5a5}',
    '.box.compact{width:auto;padding:8px 10px}',
    '.row{display:flex;align-items:center;gap:10px}',
    '.check{width:26px;height:26px;border:2px solid var(--bd);border-radius:6px;background:transparent;cursor:pointer;padding:0;flex:none;color:var(--fg)}',
    '.check:hover,.check:focus-visible{border-color:var(--ac);outline:2px solid var(--ac);outline-offset:2px}',
    '.ok{width:26px;height:26px;border-radius:6px;background:#15803d;display:flex;align-items:center;justify-content:center;flex:none}',
    '.ok svg{width:16px;height:16px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}',
    '.spin{width:18px;height:18px;border:3px solid var(--bd);border-top-color:var(--ac);border-radius:50%;animation:s .8s linear infinite;flex:none}',
    '@keyframes s{to{transform:rotate(360deg)}}',
    '@media (prefers-reduced-motion:reduce){.spin{animation-duration:2.4s}}',
    '.q{font-size:17px;font-weight:600;margin:0 0 10px}',
    'input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:transparent;color:var(--fg);font-size:16px;margin-bottom:10px}',
    'input:focus-visible{outline:2px solid var(--ac)}',
    '.btn{background:var(--ac);color:#fff;border:0;border-radius:8px;padding:8px 14px;font-size:14px;cursor:pointer}',
    '.dark .btn{color:#0b1220}',
    '.btn:focus-visible{outline:2px solid var(--fg);outline-offset:2px}',
    '.err{color:var(--er);margin-bottom:8px}',
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
  ].join('');

  function applyStyle(root) {
    if (typeof CSSStyleSheet !== 'undefined' && root.adoptedStyleSheets !== undefined) {
      try {
        if (!sheet) {
          sheet = new CSSStyleSheet();
          sheet.replaceSync(css);
        }
        root.adoptedStyleSheets = [sheet];
        return;
      } catch (e) {}
    }
    var s = doc.createElement('style');
    s.textContent = css;
    root.appendChild(s);
  }

  function dict(server, lang) {
    var k = server + '|' + lang;
    if (!dicts[k]) {
      dicts[k] = fetch(server + '/locales/' + lang + '.json')
        .then(function (r) { return r.ok ? r.json() : {}; })
        .catch(function () { return {}; });
    }
    return dicts[k];
  }

  function post(server, path, body) {
    return fetch(server + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    });
  }

  function h(tag, attrs) {
    var e = doc.createElement(tag);
    var a = attrs || {};
    for (var k in a) {
      if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]);
      else e.setAttribute(k, a[k]);
    }
    for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) e.append(arguments[i]);
    return e;
  }

  var tick = function () {
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    svg.appendChild(p);
    return svg;
  };

  async function findNonce(salt, d, yieldEvery) {
    var enc = new TextEncoder();
    for (var n = 0; ; n++) {
      var a = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(salt + n)));
      var ok = true;
      for (var i = 0; i < d; i++) {
        if (((i % 2 === 0) ? a[i >> 1] >> 4 : a[i >> 1] & 15) !== 0) { ok = false; break; }
      }
      if (ok) return n;
      if (yieldEvery && n % yieldEvery === yieldEvery - 1) await new Promise(function (r) { setTimeout(r, 0); });
    }
  }

  var workerSource = 'var findNonce=' + findNonce.toString() + ';self.onmessage=function(e){findNonce(e.data.salt,e.data.d,0).then(function(n){self.postMessage(n)})}';

  function mine(salt, d, job) {
    return new Promise(function (ok, ko) {
      var w = null;
      try {
        w = new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
      } catch (e) {}
      if (!w) {
        findNonce(salt, d, 1500).then(ok, ko);
        return;
      }
      job.cancel = function () { w.terminate(); ko(new Error('cancelled')); };
      w.onmessage = function (e) { w.terminate(); ok(e.data); };
      w.onerror = function () { w.terminate(); findNonce(salt, d, 1500).then(ok, ko); };
      w.postMessage({ salt: salt, d: d });
    });
  }

  var errorKey = {
    wrong: 'w_wrong',
    expired: 'w_expired',
    rate_limited: 'w_rate',
    origin_not_allowed: 'w_origin',
    unknown_site: 'w_site',
    blocked: 'w_blocked',
    network: 'w_network'
  };

  function render(el, o) {
    o = o || {};
    var server = String(o.server || origin).replace(/\/$/, '');
    var root = el.shadowRoot || el.attachShadow({ mode: 'open' });
    root.innerHTML = '';
    applyStyle(root);

    var fieldName = o.fieldName || 'c11-token';
    var field = el.querySelector('input[name="' + fieldName + '"]') || el.appendChild(h('input', { type: 'hidden', name: fieldName }));
    var trap = el.querySelector('input[data-c11-trap]');
    if (!trap) {
      trap = h('input', { type: 'text', name: 'c11-website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', 'data-c11-trap': '1' });
      trap.style.position = 'absolute';
      trap.style.left = '-9999px';
      trap.style.width = '1px';
      trap.style.height = '1px';
      trap.style.opacity = '0';
      el.appendChild(trap);
    }

    var wrap = h('div', { class: 'box' });
    var live = h('div', { class: 'sr', 'aria-live': 'polite', role: 'status' });
    root.append(wrap, live);

    var state = { ch: null, t: {}, token: '', theme: '', timer: 0, job: {}, waiters: [], seq: 0, dead: false, untrusted: false };
    var born = Date.now();
    var moves = 0;
    var last = null;
    var dirs = {};
    var bump = function (e) {
      if (moves < 100) moves++;
      if (e && e.type === 'pointermove') {
        if (last) {
          var dx = e.clientX - last[0];
          var dy = e.clientY - last[1];
          if (dx * dx + dy * dy > 16) dirs[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8] = 1;
        }
        last = [e.clientX, e.clientY];
      }
    };
    var events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'];
    events.forEach(function (n) { doc.addEventListener(n, bump, { passive: true }); });

    var t = function (k) { return state.t[k] || k; };
    var say = function (s) { live.textContent = s; };
    var cls = function (extra) { return 'box ' + (state.theme || '') + (o.size === 'compact' ? ' compact' : '') + (extra ? ' ' + extra : ''); };
    var spinner = function (label) { return h('div', { class: 'row' }, h('span', { class: 'spin' }), h('span', {}, label || '')); };
    var signals = function () {
      return {
        wd: navigator.webdriver === true,
        hp: trap.value,
        t: Date.now() - born,
        p: moves,
        pe: Object.keys(dirs).length,
        tr: !state.untrusted,
        lg: (navigator.languages || []).length,
        sw: screen.width,
        ow: g.outerWidth
      };
    };

    function settle(err, token) {
      var list = state.waiters;
      state.waiters = [];
      list.forEach(function (w) { err ? w.reject(new Error(err)) : w.resolve(token); });
    }

    function done(token, ttl) {
      state.token = token;
      field.value = token;
      wrap.className = cls();
      wrap.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'ok' }, tick()), h('span', {}, t('w_ok'))));
      say(t('w_ok'));
      clearTimeout(state.timer);
      state.timer = setTimeout(function () { if (!state.dead) load(); }, Math.max(10, (ttl || 300) - 10) * 1000);
      if (o.onSuccess) o.onSuccess(token);
      el.dispatchEvent(new CustomEvent('c11-verified', { detail: { token: token }, bubbles: true, composed: true }));
      settle(null, token);
    }

    function fail(code) {
      var key = errorKey[code] || 'w_error';
      wrap.className = cls();
      wrap.replaceChildren(
        h('div', { class: 'err', role: 'alert' }, t(key)),
        h('button', { class: 'btn', type: 'button', onclick: function () { load(); } }, t('w_retry'))
      );
      say(t(key));
      if (o.onError) o.onError(code);
      settle(code);
    }

    function send(answer) {
      var seq = state.seq;
      wrap.replaceChildren(spinner(t('w_loading')));
      post(server, '/api/solve', { id: state.ch.id, answer: answer, signals: signals() }).then(function (r) {
        if (state.dead || seq !== state.seq) return;
        if (r.ok) done(r.data.token, r.data.expires_in);
        else if (r.data.error === 'wrong' || r.data.error === 'expired') load(r.data.error);
        else fail(r.data.error);
      }, function () { if (!state.dead) fail('network'); });
    }

    function panelMath() {
      var input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', 'aria-label': t('w_math') });
      var go = function (e) {
        if (e && e.isTrusted === false) state.untrusted = true;
        send(input.value);
      };
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(e); } });
      wrap.replaceChildren(
        h('p', { class: 'q' }, t('w_math') + ' ' + state.ch.question + ' = ?'),
        input,
        h('button', { class: 'btn', type: 'button', onclick: go }, t('w_go'))
      );
      input.focus();
    }

    function solvePow(silent) {
      if (!silent) wrap.replaceChildren(spinner(t('w_pow')));
      var seq = state.seq;
      mine(state.ch.salt, state.ch.difficulty, state.job).then(function (nonce) {
        if (!state.dead && seq === state.seq) send(nonce);
      }, function (e) {
        if (!state.dead && seq === state.seq && e.message !== 'cancelled') fail('error');
      });
    }

    function open() {
      var type = state.ch && state.ch.type;
      if (type === 'math') panelMath();
      else if (type === 'pow' || type === 'invisible') solvePow(type === 'invisible');
    }

    function idle(note) {
      wrap.className = cls();
      wrap.replaceChildren(
        note ? h('div', { class: 'err' }, t(note)) : null,
        h('div', { class: 'row' },
          h('button', { class: 'check', type: 'button', 'aria-label': t('w_check'), onclick: function (e) { if (!e.isTrusted) state.untrusted = true; open(); } }),
          h('span', {}, t('w_check')))
      );
    }

    function load(reason) {
      state.seq++;
      if (state.job.cancel) { state.job.cancel(); state.job = {}; }
      clearTimeout(state.timer);
      state.token = field.value = '';
      state.untrusted = false;
      wrap.className = cls();
      wrap.replaceChildren(spinner());
      var seq = state.seq;
      return post(server, '/api/challenge', { siteKey: o.siteKey }).then(function (r) {
        if (state.dead || seq !== state.seq) return;
        if (!r.ok) return Promise.all([dict(server, 'en'), dict(server, o.lang || 'en')]).then(function (d) {
          state.t = Object.assign({}, d[0], d[1]);
          fail(r.data.error || 'error');
        });
        state.ch = r.data;
        var pref = o.lang === 'auto' ? (navigator.language || 'en').slice(0, 2) : o.lang;
        var lang = pref || r.data.lang || 'en';
        return Promise.all([dict(server, 'en'), dict(server, lang)]).then(function (d) {
          if (state.dead || seq !== state.seq) return;
          state.t = Object.assign({}, d[0], d[1]);
          root.host.setAttribute('dir', state.t.dir === 'rtl' ? 'rtl' : 'ltr');
          state.theme = o.theme || r.data.theme;
          wrap.className = cls();
          if (state.ch.type === 'invisible') {
            wrap.replaceChildren();
            wrap.hidden = true;
            solvePow(true);
          } else {
            wrap.hidden = false;
            if (reason === 'wrong' || reason === 'expired') say(t(errorKey[reason]));
            idle(reason === 'wrong' || reason === 'expired' ? errorKey[reason] : null);
          }
        });
      }, function () { if (!state.dead) fail('network'); });
    }

    var api = {
      reset: function () { settle('reset'); return load(); },
      getToken: function () { return state.token; },
      execute: function () {
        if (state.token) return Promise.resolve(state.token);
        return new Promise(function (resolve, reject) {
          state.waiters.push({ resolve: resolve, reject: reject });
          if (state.ch && state.ch.type !== 'invisible' && wrap.querySelector('.check')) open();
        });
      },
      destroy: function () {
        state.dead = true;
        clearTimeout(state.timer);
        if (state.job.cancel) state.job.cancel();
        events.forEach(function (n) { doc.removeEventListener(n, bump); });
        settle('destroyed');
        root.innerHTML = '';
      }
    };

    load();
    return api;
  }

  g.Captcha11 = { render: render };

  var auto = function () {
    doc.querySelectorAll('.c11-captcha[data-sitekey]').forEach(function (el) {
      if (el.shadowRoot) return;
      render(el, {
        siteKey: el.dataset.sitekey,
        lang: el.dataset.lang,
        theme: el.dataset.theme,
        size: el.dataset.size,
        onSuccess: el.dataset.callback ? function (tok) { g[el.dataset.callback](tok); } : undefined,
        onError: el.dataset.errorCallback ? function (c) { g[el.dataset.errorCallback](c); } : undefined
      });
    });
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', auto);
  else auto();
})(window);
