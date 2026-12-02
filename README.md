<p align="center">
  <img src="assets/logo.png" alt="11Captcha" width="480">
</p>

<p align="center">
  <strong>Open-source, self-hosted CAPTCHA protection.</strong><br>
  Your server, your data, no third-party CAPTCHA service.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.2.0-0066FF?style=flat-square" alt="Version 1.2.0">
  <img src="https://img.shields.io/badge/license-MIT-22C55E?style=flat-square" alt="MIT License">
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 20+">
  <img src="https://img.shields.io/badge/PostgreSQL-12%2B-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 12+">
</p>

<p align="center">
  <a href="https://bahati11-site.pages.dev/11captcha/docs"><b>Documentation</b></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#integration">Integration</a> ·
  <a href="#security">Security</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## Features

| | |
|---|---|
| **Challenges** | Math, Proof of Work, Invisible and Random |
| **Widget** | Accessible, light and dark themes, 6 languages (`fr` `en` `es` `de` `it` `pt`) |
| **Dashboard** | Websites, API keys, settings and analytics |
| **Anti-spam** | Risk scoring, rate limiting, adaptive difficulty, progressive bans, blocklists |
| **SDKs** | Separate `@11captcha/browser` and `@11captcha/server` packages |
| **Operations** | REST API, CLI, automatic backups, SQL migrations |

**Built with** Node.js, React, TypeScript, PostgreSQL and Docker.

## Quick start

### Docker (recommended)

```bash
git clone https://github.com/bahati11-web/11Captcha.git
cd 11Captcha
cp .env.example .env
openssl rand -hex 32   # use the output as APP_SECRET
```

Set `APP_SECRET` and `POSTGRES_PASSWORD` in `.env`, then start:

```bash
docker compose up -d --build
```

### Without Docker

Requires Node.js 20+ and PostgreSQL 12+. From the cloned repository:

```bash
node bin/11captcha.js install
# start PostgreSQL and check DATABASE_URL in .env
node bin/11captcha.js start
```

### First website

1. Open `http://localhost:3011` and create the administrator account (the first one registered).
2. In the dashboard, add your domain without the protocol (`example.com`).
3. Copy the site key and the secret key. **The secret key is shown only once.**

## Integration

### 1. Add the widget

```html
<script src="https://captcha.example.com/widget.js" async></script>

<form method="POST" action="/contact">
  <input type="email" name="email" required>
  <div class="c11-captcha" data-sitekey="11c_pk_..."></div>
  <button type="submit">Send</button>
</form>
```

The form submits the token in the `c11-token` field.

### 2. Verify on your server

```js
async function captchaOk(token, ip) {
  const res = await fetch('https://captcha.example.com/api/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: process.env.CAPTCHA_SECRET, response: token, remoteip: ip })
  });
  const data = await res.json();
  return data.success === true;
}
```

> [!IMPORTANT]
> Always verify tokens on your backend. Never expose the secret key in browser code. Tokens are single-use.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `APP_SECRET` | generated | Application secret, 32 characters minimum (required with Docker Compose) |
| `POSTGRES_PASSWORD` | none | Database password (required with Docker Compose) |
| `DATABASE_URL` | none | PostgreSQL connection string (built automatically by Compose) |
| `PORT` | `3011` | Listening port |
| `ALLOW_REGISTER` | `false` | Allow additional administrator accounts |
| `TRUST_PROXY` | `0` | Number of trusted reverse proxies |
| `COOKIE_SECURE` | `false` | Force the `Secure` cookie attribute |
| `BACKUP_INTERVAL_HOURS` | `24` | Automatic backup interval (`0` disables) |
| `BACKUP_KEEP` | `7` | Number of backups kept |

See the [documentation](https://bahati11-site.pages.dev/11captcha/docs) for all options.

## Security

- HttpOnly, SameSite=Strict session cookies
- Passwords hashed with scrypt; secret keys and tokens stored as hashes
- Password changes invalidate other sessions
- Origin validation, strict Content Security Policy and security headers
- No IP addresses in analytics

**Production checklist:** use HTTPS, set `COOKIE_SECURE=true`, set `TRUST_PROXY` to your number of proxies, and run a single instance (anti-abuse counters are kept in memory).

**Vulnerabilities:** report them privately to the maintainer, not in a public issue.

## Development

```bash
npm install
npm test
npm run dev -w dashboard
npm run build
```

## Contributing

1. Fork the repository and create a branch.
2. Make your changes and run `npm test`.
3. Open a Pull Request against `main`.

All Pull Requests are reviewed before being merged.

---

<p align="center">
  © 2026 11Captcha · Maintained by <a href="https://bahati11-site.pages.dev/">Bahati11</a>
</p>
