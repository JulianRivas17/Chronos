# Chronos

A **demo project** for trying out **Supabase** with a desktop-style app. It began as an
**Electron + Supabase** experiment and now runs as a plain web app (Vite + React + TypeScript),
with the same Supabase backend.

It is a small timesheet: admins organize work, and users log the hours they spend on it.
It is meant for learning and experimenting, not for production use.

## What it shows

| Supabase feature | Where it is used |
|---|---|
| **Auth** (email + password) | Sign in, session restore, admin and user roles |
| **Postgres + migrations** | `supabase/migrations/`: companies → projects → tasks → time entries |
| **Row Level Security** | Users only see their projects and log hours only on tasks assigned to them |
| **Database functions (RPC)** | `save_week` saves a whole week in one transaction |
| **Triggers** | A user cannot log more than 24 hours in a day |
| **Edge Functions** | `create-user` creates accounts with the secret key, which never reaches the browser |

## How it works

- **Admin**: creates companies, projects inside companies and tasks inside projects. Adds
  people to a project and assigns them its tasks.
- **User**: fills a weekly grid with hours per task (Monday to Sunday) and an optional
  description, only on the tasks assigned to them.

The UI supports Spanish and English, and light and dark themes.

## Quick start

You need Node.js 20.19+ (or 22.12+) and a Supabase project.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your project's URL and publishable key
   (Supabase dashboard → Project Settings → API):

   ```bash
   VITE_SUPABASE_URL=https://<your-project>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
   ```

3. Link the project, then apply the schema and deploy the Edge Function:

   ```bash
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   npx supabase functions deploy create-user
   ```

4. Create the first admin. Add a user in the dashboard (Authentication → Users), then run
   this in the SQL editor:

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

5. Start the app and sign in:

   ```bash
   npm run dev
   ```

From then on, the admin creates other users from the app.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the built app |
| `npm run typecheck` | Type-checks only |

## Project structure

```
src/
  admin/      Admin screens: companies, projects, users
  timesheet/  Weekly hours grid
  auth/       Sign-in screen
  data/       Repository: the only place that talks to Supabase
  domain/     App types
  i18n/       Translations (es, en) and the language switcher
  ui/         Shared components: toasts, dialogs, multi-select, theme toggle
supabase/
  migrations/ Database schema, RLS policies and functions
  functions/  Edge Functions
```
