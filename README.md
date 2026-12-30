# Sweety — Blood Glucose Tracker

Sweety is a small full-stack web application for recording up to four blood glucose readings per day and reviewing daily, month-to-date and previous-month reports. It uses React, Node.js/Express and PostgreSQL, as required by the Kenpath assessment.

[Sign in](docs/screenshots/01-login.png) · [Dashboard](docs/screenshots/02-dashboard.png) · [Validation](docs/screenshots/03-validation.png) · [Empty journal](docs/screenshots/04-empty-report.png) · [Mobile](docs/screenshots/05-mobile.png)

## Hosted assessment demo

[Deploy Sweety to Render](https://render.com/deploy?repo=https://github.com/atharv-gaikwad/sweety)

The blueprint builds React, serves it through Express and initializes a new PostgreSQL database. It generates a session secret and disables external database access. Use the assigned web service URL and register a test account with fictional details. The local seed account is not created. Use synthetic readings only. Free Render databases expire after 30 days. Deploy future updates manually.

## Features

- Register with name, email and password; sign in with a hashed-password check and an 8-hour JWT session.
- Add, view, edit and delete your own readings only.
- Four slots: Morning (fasting), After breakfast, After lunch and After dinner.
- Server-side validation for required values, whole numbers 40–600 mg/dl, valid non-future dates, duplicate slots and maximum four readings per day. PostgreSQL also enforces the value, slot and uniqueness constraints.
- Daily, month-to-date and previous-month reports with highest, lowest, average (one decimal in the UI) and reading count; daily slot details and friendly empty states.
- Optional bonuses implemented: pagination on `GET /api/readings` and Docker Compose for PostgreSQL.

## Project structure

```text
sweety/
├── client/
│   ├── src/
│   │   ├── api.js           # HTTP client and error handling
│   │   ├── main.jsx         # React authentication, forms, reports, dashboard
│   │   └── styles.css       # Responsive styling
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── db/
│   │   ├── schema.sql       # Tables, database constraints
│   │   ├── init.js          # Schema initialization
│   │   └── seed.js          # Demo account and sample readings
│   ├── src/
│   │   ├── app.js           # Express API and auth middleware
│   │   ├── config.js        # Environment configuration
│   │   ├── db.js            # PostgreSQL pool and transactions
│   │   ├── domain.js        # Validation and reporting logic
│   │   └── index.js         # Server startup and shutdown
│   ├── test/
│   │   ├── unit.test.js
│   │   └── integration.test.js
│   └── package.json
├── docs/
│   ├── screenshots/         # Browser screenshots with synthetic data
│   └── QA.md                # Acceptance checklist and recording guide
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json             # npm workspaces and root commands
└── README.md
```

## Prerequisites

- Node.js 22 or later (with npm), Git
- PostgreSQL 16, either via Docker Desktop/Compose or a locally installed PostgreSQL service
- A browser (Chrome, Edge, Firefox, etc.)

## Quick start (Windows PowerShell)

Open a PowerShell terminal in the `sweety` directory. All commands below run from this root unless stated otherwise.

### 1. Install and configure

```powershell
npm.cmd ci
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Open `.env` in your editor and replace `JWT_SECRET` with the generated value. Leave the other example values as-is when using the default Docker setup. The lockfile pins dependency versions. If PowerShell blocks npm.ps1, use npm.cmd for the commands below.

Never commit `.env` or real passwords. The example DB password and demo credentials are development-only.

### 2. Start PostgreSQL

Start Docker Desktop, then run:

```powershell
docker compose up -d db
docker compose ps
```

Once `db` is healthy, run:

```powershell
npm run db:init
npm run db:seed
```

**Without Docker:** create a PostgreSQL role and two databases using pgAdmin or `psql` as a database administrator. For the example `.env`:

```sql
CREATE ROLE sweety LOGIN PASSWORD 'sweety_dev_password';
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

If the role/databases already exist, do not recreate or drop them; use appropriate credentials in `.env`. Then run the same `db:init` and `db:seed` commands.

### 3. Start server and client

Terminal 1:

```powershell
npm run dev:server
```

Terminal 2 (same project root):

```powershell
npm run dev:client
```

- App: http://localhost:5173
- API: http://localhost:4000/api/health
- Demo account: `demo@sweety.example` / `SweetyDemo2026!`

The demo seed is safe to rerun: existing readings are not overwritten, and the demo user's password is reset to the documented demo password. It uses the application's current date and the current/previous month so the dashboard is populated. Use synthetic readings only, not actual medical information.

### 4. Production-style local build

Stop the development processes first. Run:

```powershell
npm run build
npm start
```

Open http://localhost:4000. Express serves the built frontend and the API from the same origin. In development, Vite proxies `/api` to Express. No separate CORS configuration is needed for this setup.

## Tests

Run pure domain unit tests (no database or dependency installation required on Node 22):

```powershell
npm test
```

Run real HTTP + PostgreSQL integration tests. With Docker and the example `.env`, create the separate test DB once:

```powershell
docker compose exec db createdb -U sweety sweety_test
npm run test:integration
```

If `sweety_test` already exists, skip the `createdb` command. With local PostgreSQL, use the database created earlier. `TEST_DATABASE_URL` must point to a separate DB whose name ends in `_test`. Tests create a random isolated schema and remove it on completion; they do not reset the development database. Tests cover registration, bcrypt hashing, login, authorization, isolation, validation, database constraints, concurrency, CRUD, date ranges, empty reports and pagination.

See [docs/QA.md](docs/QA.md) for the browser acceptance checklist, required screenshots and submission instructions.

## How a reading gets saved

1. ReadingForm in client/src/main.jsx checks the input. Dashboard.save chooses POST for a new reading or PUT for an edit.
2. The API helper adds the bearer token. Authentication in server/src/app.js gets the user ID from the signed token.
3. validateReading checks the request. The transaction locks the user row so a second write waits for the first to finish. checkSlot skips the edited row itself.
4. PostgreSQL enforces the allowed slots and unique user, date and slot combination. A failed write rolls back.
5. React requests fresh reports for the saved date. buildReports filters rows into the three inclusive ranges and summarize computes the metrics.

## API reference

All `/api/readings` and `/api/reports` routes require `Authorization: Bearer <token>`. Authenticated users are determined from the verified token, never from a supplied `user_id`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database connectivity |
| GET | `/api/meta` | Application date and time zone |
| POST | `/api/auth/register` | Register `{name,email,password}`; returns user and token |
| POST | `/api/auth/login` | Login `{email,password}`; returns user and token |
| POST | `/api/auth/logout` | Revoke the current bearer token and return 204 |
| GET | `/api/auth/me` | Current user |
| GET | `/api/readings?date=2026-10-15&page=1&limit=20` | List own readings; date filter optional; pagination defaults to 20, max 100 |
| POST | `/api/readings` | Create a reading |
| PUT | `/api/readings/:id` | Replace date, slot and value of an owned reading |
| DELETE | `/api/readings/:id` | Delete an owned reading |
| GET | `/api/reports?date=2026-10-15` | Daily, month-to-date and previous-month reports |

Reading payload example (use a non-future date):

```json
{"date":"2026-10-15","slot":"morning","value":105}
```

Slot IDs: `morning`, `after_breakfast`, `after_lunch`, `after_dinner`.

Errors are JSON, e.g. `{"error":"Please enter a glucose value."}`. Typical status codes: 400 invalid input, 401 not authenticated/invalid credentials, 404 missing or non-owned reading, 409 duplicate/full day or duplicate email, 500 unexpected server error. Successful creation returns 201 and deletion returns 204.

### Report semantics

For a selected date of 15 October 2026, the daily period is 15 October, month-to-date is 1–15 October, and monthly is **1–30 September**, not the whole selected month. All boundaries are inclusive. A report with no readings has `highest`, `lowest` and `average` set to `null` and `count: 0`. Report calculations use at most two months of readings per user (no more than 248 rows). The frontend formats average with exactly one decimal place. Historical dates can be viewed through the report date selector.

## Notes

**Assumptions and design decisions**

- The assessment says MERN + PostgreSQL but explicitly requires PostgreSQL. The implementation uses PostgreSQL instead of MongoDB; no MongoDB service is needed.
- The application date is defined by `APP_TIME_ZONE` (default `Asia/Kolkata`), not by the database server's clock. Both API validation and the UI use that date. Dates are stored as PostgreSQL `DATE` values, not timestamps.
- A registered user may start tracking immediately. Passwords have a minimum of 8 characters and a maximum of 72 UTF-8 bytes to avoid bcrypt truncation. Email addresses are trimmed and normalized to lowercase.
- When all four slots are taken, the fifth attempt returns the maximum-four error. When fewer than four are taken, a duplicate returns the slot-specific error. Updating a reading excludes its own ID from these checks.
- The unique `(user_id, reading_date, slot)` constraint and the four allowed slot values jointly enforce the limit. A transaction locks the user's row before mutation to handle simultaneous requests. All read and mutation queries are user-scoped and parameterized.
- Each session has a signed JWT with a random ID and an eight-hour expiry. The server checks the signature, expiry and revoked_tokens table on each protected request. Logout stores only the revoked ID and expiry, then clears sessionStorage. Subsequent logouts clean up expired entries. If offline, the browser clears its session and warns that server revocation was unconfirmed. Run npm run db:init when upgrading an older database.
- The form checks required fields, integer range and future dates. The server repeats validation and checks the saved slots inside the transaction. No treatment recommendations are provided.
- This is a take-home assessment prototype, not a production medical records system. Pagination and Docker are the only selected bonuses; charts, doctor accounts, Redis and background jobs are not required and were deliberately omitted to keep scope focused.

**With more time:** add automated React component/browser tests, request rate limiting, HTTP-only secure cookie authentication with CSRF protection, production security headers and TLS, deployment CI, audit logs, database migration tooling and additional accessibility review. A real health-data deployment would require a separate privacy/security and compliance review.

## Evidence and submission

This project was developed with AI assistance. See [the QA notes](docs/QA.md) for local verification and submission steps. The screenshots use synthetic data. Keep .env and local database files private.
