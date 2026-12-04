# CS 124 Honors website

The course site for CS 124 Honors at Illinois: the public pages (home, schedule,
assignments, resources, staff, hall of fame, course info) and the tools staff and
students use during the semester (check-in, grading, final grades, walkthroughs,
support tickets). Built with Next.js (App Router), Supabase, and NextAuth with
CILogon (Illinois sign-in). Deployed on Vercel from `main`.

## Running it

```bash
npm ci
npm run dev        # http://localhost:3000
```

Put these in `.env.local` (server-only unless the name starts with `NEXT_PUBLIC_`):

| Variable | What it's for |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Database. Only the server talks to Supabase. |
| `NEXT_PUBLIC_SUPABASE_URL` | Lets `next/image` load photos from Supabase Storage. |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET` | Sessions. Keep the secret stable across deploys. |
| `CILOGON_ISSUER`, `CILOGON_CLIENT_ID`, `CILOGON_CLIENT_SECRET` | Illinois sign-in. |
| `ATTENDANCE_SECRET` | Optional; check-in codes fall back to `NEXTAUTH_SECRET`. |
| `PRAIRIELEARN_API_TOKEN`, `PRAIRIELEARN_COURSE_INSTANCE` (`_ID` also works), `PRAIRIELEARN_HOST` | Optional; fills MP names and links in the MP editor. |
| `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_KEY_BASE64` | Optional; attendance sheet sync and sheet sharing. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Support ticket email (see `SUPPORT_SETUP.md`). |

## How it's organized

- `app/`: pages and API routes (`app/api/`). Public pages are server components
  that read data through `lib/courseData.js`; staff tools are client components
  that call the API.
- `components/`: shared UI. `components/staff/` holds the staff tools (events,
  gradebook, people, final grades, PM guide).
- `lib/`: everything that isn't UI: roles, the term calendar, data loaders,
  validation, and helpers shared by pages and API routes.
- `middleware.js`: which signed-in roles can open each staff page. API routes
  check permissions again on their own.
- `scripts/`: SQL for the Supabase SQL editor.
- `tests/`: Vitest API and unit tests (`tests/api`) and Playwright browser tests
  (`tests/e2e`).

### Roles

Course lead (`LEAD`), lead web developer (`LEAD_WEB`), head PM (`HEAD`), PM, and
student, from `lib/roles.js`. Signed-in staff get extra tabs at the end of the
top bar (`ROLE_TOOLS` in `lib/siteConfig.js`):

| Tab | Who | What |
| --- | --- | --- |
| Check in | everyone | Enter an event's code |
| My group | PMs | Roster and sprint completion |
| People | course leads, head PMs | Roster, roles, groups, CSV import |
| Events | staff | Events, check-in codes, attendance |
| Grading | PMs, head PMs, course leads | Understanding checks, gradebook, final grades, MPs |
| Support tickets | lead web developers | Reports from the Support form |

### Nothing to update each semester

The current term and its first day of classes come from the date
(`lib/term.js`). Sprints, MPs, events, and final grades from earlier terms drop
off on their own. Course staff add the new semester's sprints, MPs, and events
on the site.

## Database

`scripts/production-schema.sql` is every table and column the app needs, and
`scripts/support-tickets.sql` adds the support tables and rate limit. Both are
safe to re-run. `scripts/test-schema.sql` creates the `test_` copies the test
suites use.

One-off scripts still waiting to run:

- `scripts/migrate-walkthroughs.sql`: walkthroughs and resource topics. Run it
  before deploying walkthroughs.
- `scripts/drop-unused-columns.sql`: removes old event columns. Run it only after
  the live site no longer reads them.

Once a one-off script has run in production, fold any schema it adds into
`production-schema.sql` and delete it.

## Tests

```bash
npx playwright install chromium   # once
npm test                          # Vitest: API routes, permissions, validation
npm run test:e2e                  # Playwright: real browser, production build on :3100
```

Both suites need `.env.test.local` with Supabase credentials and
`USE_TEST_TABLES=true`; they only ever touch `test_` tables. Don't run them at the
same time: they share those tables. Browser tests replace CILogon with signed
test sessions and turn off live Google Sheets and email.

Builds for the browser tests go to `.next-e2e`, so they can run beside
`npm run dev`. `NEXT_DIST_DIR=.next-check npm run build` checks a build the same
way.

The PM guide's pictures in `public/guide/` are screenshots of the real UI with
made-up students. Regenerate them after changing those screens:

```bash
GUIDE_SHOTS=1 npx playwright test guide-screenshots
```

Not covered by the automated tests: real CILogon sign-in, live Google Sheets,
live email, and production data.

## Dependencies

`support-mailer` is an npm alias for Nodemailer 10 (NextAuth v4 pins an older
optional peer). Next.js's PostCSS is overridden within PostCSS 8; check the
override when upgrading Next.js, and run `npm audit` after dependency updates.
