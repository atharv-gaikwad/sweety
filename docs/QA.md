# Acceptance and submission checklist

Run this checklist on your own machine before sending the assessment. Use the demo account and synthetic readings only.

## Local verification

- [ ] `npm install` completes; `package-lock.json` exists.
- [ ] PostgreSQL starts; `npm run db:init` and `npm run db:seed` succeed.
- [ ] `npm test` passes (12 unit tests).
- [ ] `npm run test:integration` passes against the separate test database.
- [ ] `npm run build` succeeds.
- [ ] `npm run dev:server` and `npm run dev:client` start; health endpoint returns `{"status":"ok"}`.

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

## Capture genuine submission evidence

Save screenshots in `docs/screenshots/` (the folder is already in the repository), suggested names:

1. `01-login.png` — sign-in screen, password not visible.
2. `02-dashboard.png` — seeded account, all four readings and reports.
3. `03-validation.png` — form with a real validation error.
4. `04-empty-report.png` — a new account or date with no readings.

Optional: record a 2–3 minute demo showing registration, login, creation, duplicate rejection, edit, delete and the report date selector. On Windows, use the Snipping Tool's screen recording feature or a screen recorder. Do not record your `.env`, private accounts, or real medical information.

## Publish the existing repository

After verifying the project, create an **empty public repository** named `sweety` on GitHub (do not initialize it with a README, license or gitignore). If you received the ZIP, extract it and open the `sweety` folder; the `.git` directory contains actual implementation milestone commits. If you received the bundle, run `git clone sweety.bundle sweety` instead. Do not initialize another repo if `.git` is present.

```powershell
git status
git log --oneline
git config user.name "YOUR NAME"
git config user.email "YOUR GITHUB EMAIL"
git add package-lock.json
git commit -m "Lock dependencies after local installation"
```

When the tests have genuinely run and screenshots are captured, update these QA checkboxes and commit the evidence:

```powershell
git add docs/QA.md docs/screenshots
git commit -m "Document local acceptance checks and capture app evidence"
git status
git remote add origin https://github.com/YOUR_USERNAME/sweety.git
git push -u origin main
```

If you made legitimate fixes, commit them separately as you work. Confirm the GitHub repo is public, contains the README, source, lockfile and screenshots, and does **not** contain `.env`, tokens, or `node_modules`. Open the public link in a private browser window to verify it works.

Reply directly to the Kenpath assignment email with the public repo URL and the actual screenshots or recording. Do not claim that the app passed tests unless you ran them.
