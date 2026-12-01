<h1 align="center">11Captcha</h1>

<p align="center">
  <strong>Self-hosted CAPTCHA protection for everyone.</strong>
</p>

<p align="center">
  Open source CAPTCHA infrastructure.<br>
  Complete control over your security, data and privacy.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/11Captcha-v1.2.0-6366F1?style=for-the-badge">
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge">
  <img src="https://img.shields.io/badge/Self--Hosted-Yes-0EA5E9?style=for-the-badge">
  <img src="https://img.shields.io/badge/Status-Active-6366F1?style=for-the-badge">
</p>

---

11Captcha is an open-source CAPTCHA solution that you can host on your own server. Manage your websites, API keys, security settings and analytics from a modern dashboard. No third-party CAPTCHA services required.

## Features

- **Multiple challenges:** Math, Proof of Work, Invisible and Random modes.
- **Lightweight widget:** Accessible, responsive and available in 6 languages.
- **Modern dashboard:** Manage websites, API keys, settings and analytics.
- **REST API:** Easy integration with your applications.
- **Advanced security:** Rate limiting, adaptive difficulty, bot detection and IP blocking.
- **Privacy-focused:** Your data stays on your own infrastructure.
- **Backup & Restore:** Automated backups and database recovery.
- **Developer-friendly:** Separate browser and server SDKs.

## Tech Stack

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white">
</p>

## Requirements

- Docker & Docker Compose
- Or Node.js 20+
- PostgreSQL 12+

## Installation

Clone the repository:

```bash
git clone https://github.com/bahati11-web/11Captcha.git
cd 11Captcha
cp .env.example .env
```

Configure your `.env` file with a database password and an application secret.

Generate a secure secret:

```bash
openssl rand -hex 32
```

Start the application:

```bash
docker compose up -d --build
```

Access the dashboard:

```text
http://localhost:3011
```

The first registered account automatically becomes the administrator.

## Integration

Add the widget to your HTML page:

```html
<script src="https://captcha.example.com/widget.js" async></script>

<form method="POST" action="/contact">
  <input type="email" name="email" required>

  <div
    class="c11-captcha"
    data-sitekey="YOUR_SITE_KEY">
  </div>

  <button type="submit">Submit</button>
</form>
```

**Important:** Always verify CAPTCHA tokens on your backend using your secret API key.

## Documentation

Coming soon.

## Development

Install dependencies:

```bash
npm install
```

Run tests:

```bash
npm test
```

Start the dashboard development server:

```bash
npm run dev -w dashboard
```

## Security

11Captcha implements multiple security mechanisms to protect your applications and data:

- **Secure sessions:** HttpOnly and SameSite=Strict cookies.
- **Password protection:** Passwords hashed using scrypt.
- **API security:** Secret keys and tokens stored as hashes.
- **Session management:** Password changes invalidate other active sessions.
- **Request protection:** Origin validation and dedicated security headers.
- **Content Security Policy:** Strict CSP and standard security headers.
- **Privacy:** No IP addresses stored in analytics.
- **Abuse prevention:** Rate limiting, progressive IP bans and adaptive difficulty.

**Reverse Proxy:** If deployed behind a reverse proxy, configure `TRUST_PROXY` correctly to ensure accurate IP detection and rate limiting.

**Vulnerability Disclosure:** Please report security vulnerabilities privately to the maintainer instead of opening a public issue.

## Contributing

Contributions are welcome! Help improve 11Captcha by following the steps below:

1. Fork this repository.
2. Create a new branch for your changes.
3. Make your changes and run the tests.
4. Commit and push your changes to your fork.
5. Open a Pull Request against the `main` branch.
6. Wait for the maintainer's review and approval.

All Pull Requests are subject to review before being merged.

---

<p align="center">
  © 2026 11Captcha · Maintained by Bahati11
</p>
