# Black Bulls Crypto — The Crypto Grimoire

A story-driven cryptography CTF built with Flask. Explore a 12-chapter dark-fantasy adventure, decode challenge artifacts, use progressive hints, track your score, and unlock story chapters.

> **Status:** Educational web lab. All keys, ciphers and flags are fictional training artifacts. Never use these toy cryptographic parameters to protect real data.

## Hosted lab

Public entry point: https://black-bulls-crypto-lab.pages.dev

The requested `black-bulls-crypto_lab.prages.dev` was corrected to use a valid, hyphenated Pages project name and the `pages.dev` suffix.

- **GitHub:** source of truth on `main`.
- **Cloudflare Pages:** project `black-bulls-crypto-lab`, root `cloudflare`, build `node build.mjs`, output `dist`. Set `LAB_ORIGIN` to the actual Render HTTPS origin in production and preview environments. Preview deployments are disabled by default.
- **Render:** one free Python web service in Singapore; build `pip install -r requirements.txt`, start `gunicorn wsgi:application --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120`. Set a securely generated `SECRET_KEY` in Render environment settings. Leave `ADMIN_PASSCODE` unset. Python 3.12 is used.
- `/healthz` returns readiness and the seeded chapter count. Do not add a paid database or disk without approval.

The free Render server sleeps after inactivity and may take about a minute to wake. Guest progress is temporary. Registered accounts and their chapters, XP, hints, spells and achievements are stored in Cloudflare D1 and restored after restarts or on another device. Hosting quotas apply; no paid compute, database, disk or plan upgrade is required.

## Player accounts

`/login` supports registration and sign-in. Usernames are 3–24 letters, digits or underscores. Passwords require at least 15 characters and use salted Werkzeug scrypt hashes. No email is collected; password recovery is not implemented. Optional remember-me lasts 30 days. Signing out clears the current session.

Cloudflare D1 database `black-bulls-player-accounts` is bound as `ACCOUNTS` in Pages production. Initialize it with `cloudflare/accounts-schema.sql`. Set a shared random `ACCOUNT_STORE_SECRET` privately in Cloudflare and Render; set Render's `ACCOUNT_STORE_URL` to `https://black-bulls-crypto-lab.pages.dev/_account_store`. Keep the existing `SECRET_KEY` stable. Never commit secret values.

The private bridge accepts only bounded, timestamped HMAC-signed requests and fixed parameterized operations. Login limits persist per username and peer. Progress writes use optimistic versions so stale tabs cannot overwrite newer saves. Render restores saved state into its temporary SQLite cache on each request. Keep the configured single Gunicorn worker; a process lock serializes cache restoration and mutations. D1 is authoritative.

Guest progress is copied on registration. Existing-account sign-in restores saved progress. Reset journey clears progress and achievements but preserves the account. New dashboard artwork is inspired by the supplied reference; player statistics are real. The custom five-leaf book remains in the expandable lore section. Public assets now include dashboard artwork as well as CSS and JavaScript.

Pages forwards only application routes to the fixed Render origin. Only CSS and JavaScript are copied into its public asset directory. Challenge hashes, unused hints, database files and application credentials are never copied there. The public GitHub repository contains intentionally solvable puzzle materials and hashes, which are not production secrets.

## Validate before deploying

```sh
python -m unittest discover -s tests -v
node cloudflare/build.mjs
node --test tests/test_worker.mjs
```

Tests validate all 12 original puzzle artifacts against their hashes, full chapter progression, per-player isolation, sealed-chapter access, input validation, hint visibility and reset behavior. Build and public URL checks must pass before calling a release complete.

## Features

- Twelve progressive cryptography challenges, from encoding and classical ciphers to RSA and AES.
- Three levels of optional hints per challenge.
- Chapter progression, scoring, achievements, and SQLite-backed player state.
- Flask/Jinja interface with custom CSS, particle effects, and Web Audio ambience.
- JSON challenge content and a small automated test suite for flag-hash verification.

## Run locally

Requires Python 3.12 or newer.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:SECRET_KEY = [guid]::NewGuid().ToString()
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The app binds to localhost by default.

On macOS/Linux, create a virtual environment with `python3 -m venv .venv`, activate it with `source .venv/bin/activate`, then install dependencies and set `SECRET_KEY` before running `python app.py`.

## Docker

Set a private session key before starting the container:

```sh
# macOS/Linux
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
docker compose up --build
```

PowerShell:

```powershell
$env:SECRET_KEY = [guid]::NewGuid().ToString()
docker compose up --build
```

Then open [http://127.0.0.1:5000](http://127.0.0.1:5000). Docker Compose binds the app to the container interface while keeping the published host port on localhost.

The optional admin dashboard is disabled unless `ADMIN_PASSCODE` is configured. If you enable it, use a strong, private value and keep the service on a trusted network.

## Project layout

- `app/` — Flask app factory, SQLAlchemy models, routes, and services.
- `data/` — chapter and challenge content used to seed the local database.
- `templates/` and `static/` — interface, styles, and browser-side effects.
- `tests/` — tests for normalized SHA-256 flag verification.
- `database/` — local SQLite state (created at runtime; database files are ignored).

The private author solution guide and any local database are intentionally not included in this public repository.

## Responsible use

Use the challenges only in systems and environments you own or are explicitly authorized to test. Do not expose an instance to the public internet: the project includes an admin telemetry route and is an educational prototype, not a production service. Review [SECURITY.md](SECURITY.md) before deploying or reporting a vulnerability.

## License

No license has been selected. All rights are reserved by the author unless a license is added.
