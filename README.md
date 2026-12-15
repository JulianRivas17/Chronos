# Chronos

A **demo project** for trying out **Electron + Supabase**: a desktop timesheet app (Electron +
React + TypeScript) backed by Supabase. The same UI also runs as a plain web app, which makes
it easy to see what Electron adds on top.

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
| **Edge Functions** | `create-user` creates accounts with the secret key, which never reaches the app |

| Electron feature | Where it is used |
|---|---|
| **Locked-down window** | `contextIsolation`, `sandbox`, no `nodeIntegration`, no new windows or navigation away, and a Content-Security-Policy in the build |
| **Preload bridge (IPC)** | `electron/preload.ts` exposes a small fixed API as `window.desktop`; the main process checks every request |
| **Native menu** | File, View and Help, with shortcuts: Ctrl+S save, Ctrl+E export, Alt+← and Alt+→ change week |
| **Native dialogs and file system** | Export the week to CSV with the "Save as" dialog; the main process writes the file |
| **Notifications** | When a week is saved, and a Friday reminder if the week is still empty |
| **System tray** | Shows today's hours; closing the window keeps the app running in the tray |

In a browser `window.desktop` doesn't exist, so the desktop features simply don't show.

## How it works

- **Admin**: sees a dashboard (hours per week, per project and per person, for the last 4 or
  12 weeks or this year), creates companies, projects inside companies and tasks inside
  projects, adds people to a project and assigns them its tasks.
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

5. Start the desktop app and sign in:

   ```bash
   npm run dev
   ```

   Or run the web version in the browser with `npm run dev:web`.

From then on, the admin creates other users from the app.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the desktop app with hot reload |
| `npm run build` | Type-checks and builds the desktop app to `out/` |
| `npm start` | Runs the built desktop app |
| `npm run dev:web` | Starts the web version in the browser |
| `npm run build:web` | Type-checks and builds the web version to `dist/` |
| `npm run typecheck` | Type-checks only |

## Project structure

```
electron/
  main.ts     Main process: window, menu, tray, notifications, file system
  preload.ts  The bridge: the only desktop API the UI gets
resources/    App and tray icon
src/
  admin/      Admin screens: companies, projects, users
  timesheet/  Weekly hours grid
  auth/       Sign-in screen
  data/       Repository: the only place that talks to Supabase
  domain/     App types
  i18n/       Translations (es, en) and the language switcher
  ui/         Shared components: toasts, dialogs, multi-select, theme toggle
  desktop.ts  Types of the desktop bridge (undefined in a browser)
supabase/
  migrations/ Database schema, RLS policies and functions
  functions/  Edge Functions
```
