# Changelog

## 1.2.0

Anti-spam
- Risk score combining widget signals with request headers, with Standard and Strict protection levels per site
- Refusal of scripting tools, WebDriver browsers, synthetic clicks and filled honeypots
- Progressive bans after repeated failures, per-site global rate limit, cap on pending challenges and issued tokens per address
- Per-site blocklist for IP addresses and IPv4 ranges, managed from the dashboard and the API
- Blocked events are sampled to protect the database during floods

SDK
- The SDK is now split in two packages: @11captcha/browser (widget loader only) and @11captcha/server (verification only, refuses to load in a browser)
- Server package: hostname check, timeout, fail-closed behavior, createClient, Express middleware and a protect wrapper for Request and Response handlers

Other
- Migration 005 adds protection level, rate limit, blocklist and challenge address hash
- Backups include the blocklist
- README added

## 1.1.0

Security
- Admin sessions use an HttpOnly, SameSite=Strict cookie instead of browser storage, with a custom header and Origin check on every write
- Secret keys are stored as SHA-256 hashes and shown only once; the application secret is generated and stored if not provided
- Asynchronous password hashing, constant-time handling of unknown accounts, per-account and per-IP login limits
- Sessions are invalidated when the password changes, with a sign-out-everywhere action
- Content Security Policy and other security headers, request timeouts, trusted proxy hop count
- Verification tokens stored hashed, bound to the client IP, single use

Engine
- Proof of work in a Web Worker, adaptive difficulty after repeated failures
- Two-step math expressions at difficulty 5 and above
- Minimum solving time, honeypot field and automation detection
- Image challenge removed

Widget
- Keyboard and screen reader support, compact size, execute, reset and destroy API
- Automatic refresh of expired challenges and tokens, localized error messages

API
- Detailed verification response with hostname and error codes, public config and locales endpoints
- Site statistics, session management, system information and backup endpoints, OpenAPI description

Dashboard
- New React and TypeScript dashboard with live widget preview and charts

Operations
- Versioned SQL migrations, compressed JSON backups with scheduled rotation, restore command
- Languages: French, English, Spanish, German, Italian, Portuguese

## 1.0.0

- Initial stable release
