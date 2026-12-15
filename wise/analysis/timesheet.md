# Timesheet App — Analysis

## Frame

Desktop app (Electron) to manage companies and their users, and let users log weekly hours per company.
Backend: Supabase (Auth + Postgres), connected later. Until then, an in-memory data adapter behind one
repository interface.

**Users**
- **Admin**: creates companies and users, assigns users to one or more companies.
- **User**: logs hours per day for each assigned company, week by week.

## Decisions

| Topic | Decision |
|---|---|
| Hours granularity | Per user + company + day (no projects) |
| Notes | One note per user + company + week |
| Access | Email/password login; role `admin` or `user` routes to its view (mock auth until Supabase) |
| User view | Weekly grid: rows = assigned companies, columns = Mon–Sun, row/column totals, week navigation |
| Stack | Electron + `electron-vite` + React + TypeScript |
| Code style | Clean folder structure, simple code; only abstraction: data repository (in-memory → Supabase) |

## Data model (draft)

- `profiles`: id, email, full_name, role (`admin` \| `user`)
- `companies`: id, name
- `user_companies`: user_id, company_id (N:M)
- `time_entries`: user_id, company_id, date, hours — unique (user_id, company_id, date)
- `week_notes`: user_id, company_id, week_start, note — unique (user_id, company_id, week_start)

## Stories and acceptance criteria

### Epic 1 — Access

**S1. Login** — As a user, I log in with email and password to reach my view.
- Valid admin credentials open the Admin view.
- Valid user credentials open the Timesheet view.
- Invalid credentials show an error and stay on the login screen.
- Logout returns to the login screen.

### Epic 2 — Admin

**S2. Manage companies** — As an admin, I create, rename and delete companies.
- Company name is required and unique (case-insensitive).
- Deleting a company with logged hours asks for confirmation.

**S3. Manage users** — As an admin, I create users with email, name and role.
- Email is required, valid format and unique.
- New user appears in the list immediately.

**S4. Assign companies** — As an admin, I assign a user to one or more companies.
- A user can have 0..N companies; a company can have 0..N users.
- Removing an assignment hides that company from the user's grid for future weeks (existing hours are kept).

### Epic 3 — Timesheet

**S5. Weekly grid** — As a user, I see the current week (Mon–Sun) with one row per assigned company.
- Week starts on Monday; header shows the date range.
- Row totals and daily totals update as I type.

**S6. Log hours** — As a user, I enter hours per company per day.
- Accepts 0–24 with up to 2 decimals (e.g. 7.5); invalid input is rejected with a message.
- Total per day across companies cannot exceed 24.
- Changes are saved explicitly with a "Save" button; unsaved changes are flagged.

**S7. Navigate weeks** — As a user, I move to previous/next week and back to "Today".
- Leaving a week with unsaved changes asks for confirmation.

**S8. Weekly note** — As a user, I add an optional note per company for the week (max 500 chars).

## Non-functional requirements

| Characteristic | Requirement |
|---|---|
| Security | Renderer has no Node access (`contextIsolation: true`, `nodeIntegration: false`); Supabase keys only via env vars; RLS so users only read/write their own entries |
| Maintainability | UI never calls Supabase directly — only through the repository; swapping adapters touches 1 file |
| Usability | Logging a full week for 2 companies takes < 1 minute, keyboard-only (Tab between cells) |
| Performance | Week loads in < 500 ms with the in-memory adapter |
| Portability | Runs on Windows (primary); builds with `electron-builder` |

## Non-goals (v1)

- Projects/tasks, approvals, invoicing, exports.
- Admin reports of users' hours (candidate for v2).
- Password reset / self sign-up.

## Slices (one commit each)

1. Scaffold Electron + React + TS, secure window, folder structure.
2. Domain types + repository interface + in-memory adapter with seed data.
3. Login + role routing (mock auth).
4. Admin: companies CRUD.
5. Admin: users CRUD + company assignment.
6. Timesheet: weekly grid read-only + navigation.
7. Timesheet: edit, validation, save, weekly note.
8. Supabase adapter + SQL schema with RLS (when credentials are ready).
