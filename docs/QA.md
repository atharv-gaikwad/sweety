# Acceptance and submission checklist

Run this checklist on your own machine before sending the assessment. Use the demo account and synthetic readings only.

## Local verification

- [x] `npm install` completes; `package-lock.json` exists.
- [x] PostgreSQL starts; `npm run db:init` and `npm run db:seed` succeed.
- [x] `npm test` passes (12 unit tests).
- [x] `npm run test:integration` passes against the separate test database.
- [x] `npm run build` succeeds.
- [x] Built client served by Express on port 4000. GET /api/health returned HTTP 200 and status ok.

On 30 December 2026, local checks used Windows, Node 25.2.1 and PostgreSQL 16.16. All seven HTTP scenarios passed, including eight concurrent writes and session revocation. npm audit reported zero vulnerabilities. Docker Compose and the separate development servers were not exercised.

Headless Chrome verified registration, empty reports, blank and out-of-range values, creation at 40, editing to 600, refresh, confirmed deletion, logout, incorrect and correct login, the four-reading limit and February 2024 as the previous month. Screenshots cover 1440px and 360px layouts. The table below also includes manual regression cases.

## Browser acceptance tests

| Scenario | Expected result |
| --- | --- |
| Register a new user | Dashboard opens; all report periods show friendly empty states. |
| Sign out; sign in with wrong password | Clear error; no access. |
| Sign in with correct password | Dashboard displays only that account's readings. |
| Add a reading with blank value | “Please enter a glucose value.” |
| Try 39, 601, 100.5 and nonnumeric text | Clear range/whole-number error. |
| Try a future date | Date selection is restricted; direct submission is rejected by the API. |
| Add valid value 40 or 600 | Accepted. |
| Add duplicate slot on a date with fewer than 4 | Slot-specific error. |
| Fill all 4 slots; attempt a fifth | Maximum-four error. |
| Edit a reading's value | List and report immediately reflect new value. |
| Edit a reading into an occupied slot | Duplicate slot error. |
| Move a reading to another date with a free slot | Reading moves; reports refresh for its new date. |
| Delete a reading, confirm dialog | Reading disappears; count and averages refresh. |
| Select an earlier date | Daily and month-to-date ranges match selected date, monthly shows preceding calendar month. |
| Log in as a different account | No readings belonging to first account. |
| Refresh while signed in; then sign out | Session restores in same tab; logout clears it. |
| Resize window to mobile width | Form and cards remain usable; no page-wide horizontal overflow. |
| Stop API temporarily | Clear connection error; no false success. |

## Screenshot evidence

Captured in `docs/screenshots/` with synthetic data.

1. `01-login.png` — sign-in screen, password not visible.
2. `02-dashboard.png` — seeded account, all four readings and reports.
3. `03-validation.png` — form with a real validation error.
4. `04-empty-report.png` — a new account or date with no readings.

5. `05-mobile.png` — 360px dashboard.

Optional: record a 2–3 minute demo showing registration, login, creation, duplicate rejection, edit, delete and the report date selector. On Windows, use the Snipping Tool's screen recording feature or a screen recorder. Do not record your `.env`, private accounts, or real medical information.

## Publish the existing repository

Review the changes with `git status` and `git diff`. Include the code, tests, lockfile, documentation and screenshots in your commits. Keep the local environment, database, dependencies and build output private. Verify the repository and evidence links before sharing them with Kenpath.
