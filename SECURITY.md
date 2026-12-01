# Security

This repository contains an educational CTF application, not a production security product.

## Safe use

- Run locally or in an isolated lab you own or are authorized to use.
- The hosted educational demo exposes only a fixed route allowlist through Cloudflare Pages. Admin is disabled and inaccessible through that proxy. Do not enable admin on a public deployment.
- Keep `.env`, database files, and any author-only solution materials private.
- Use a unique, randomly generated `SECRET_KEY` for persistent deployments.
- Leave `ADMIN_PASSCODE` unset unless the admin dashboard is needed; when enabled, use a strong private passcode and a trusted network.
- Do not store real personal information in this training application.
- Public challenge parameters are intentionally weak, fictional artifacts and are separate from the private Flask session key.
- The lab never executes submitted code, fetches player-supplied URLs, accepts uploaded files, or shares deployment credentials with challenge logic.
- Submitted answers are redacted before attempt storage. Player responses are not cached; sessions use HTTP-only, same-site cookies and secure cookies on Render.
- Free hosting uses ephemeral SQLite. Progress can disappear on restart. This is a learning demo, not a durable or high-availability service.

## Reporting

Please report suspected vulnerabilities privately to the repository owner before public disclosure. Include the affected route or file, impact, and clear reproduction steps. Do not include real user data or credentials in a report.
