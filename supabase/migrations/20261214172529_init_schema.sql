-- Timesheet schema: profiles, companies, user-company assignments,
-- daily time entries and weekly notes. RLS on every table.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  full_name  text not null default '',
  role       text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

-- Company names are unique case-insensitively.
create unique index companies_name_unique on public.companies (lower(name));

create table public.user_companies (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

create index user_companies_company_id_idx on public.user_companies (company_id);

-- Hours reference profiles/companies directly (not user_companies),
-- so removing an assignment keeps the hours already logged.
create table public.time_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  entry_date date not null,
  hours      numeric(4, 2) not null check (hours >= 0 and hours <= 24),
  created_at timestamptz not null default now(),
  unique (user_id, company_id, entry_date)
);

create index time_entries_company_id_idx on public.time_entries (company_id);

create table public.week_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1), -- Monday
  note       text not null check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (user_id, company_id, week_start)
);

create index week_notes_company_id_idx on public.week_notes (company_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- security definer so policies on profiles can call it without recursion.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Create a profile for every new auth user.
-- Role comes from app_metadata (only settable server-side), never user_metadata.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_app_meta_data ->> 'role', 'user')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A user's total hours per day across companies cannot exceed 24.
create function public.check_daily_hours()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.time_entries t
    join (select distinct user_id, entry_date from new_rows) n
      using (user_id, entry_date)
    group by t.user_id, t.entry_date
    having sum(t.hours) > 24
  ) then
    raise exception 'Total hours per day cannot exceed 24'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create trigger time_entries_daily_limit_insert
  after insert on public.time_entries
  referencing new table as new_rows
  for each statement execute function public.check_daily_hours();

create trigger time_entries_daily_limit_update
  after update on public.time_entries
  referencing new table as new_rows
  for each statement execute function public.check_daily_hours();

-- ---------------------------------------------------------------------------
-- Grants: only signed-in users reach these tables
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.companies, public.user_companies,
  public.time_entries, public.week_notes from anon;

grant select, insert, update, delete on public.profiles, public.companies,
  public.user_companies, public.time_entries, public.week_notes to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles       enable row level security;
alter table public.companies      enable row level security;
alter table public.user_companies enable row level security;
alter table public.time_entries   enable row level security;
alter table public.week_notes     enable row level security;

-- profiles: users read their own; admins read and edit all.
-- Profiles are created by the auth trigger, never from the client.
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: admin updates" on public.profiles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- companies: users read the ones assigned to them; admins manage all.
create policy "companies: read assigned or admin" on public.companies
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.user_companies uc
      where uc.company_id = companies.id and uc.user_id = (select auth.uid())
    )
  );

create policy "companies: admin inserts" on public.companies
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "companies: admin updates" on public.companies
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "companies: admin deletes" on public.companies
  for delete to authenticated
  using ((select public.is_admin()));

-- user_companies: users read their own assignments; admins manage all.
create policy "user_companies: read own or admin" on public.user_companies
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "user_companies: admin inserts" on public.user_companies
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "user_companies: admin deletes" on public.user_companies
  for delete to authenticated
  using ((select public.is_admin()));

-- time_entries: users manage their own, only for companies assigned to them.
-- Admins can read everything (reports in v2).
create policy "time_entries: read own or admin" on public.time_entries
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "time_entries: insert own for assigned company" on public.time_entries
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.user_companies uc
      where uc.user_id = (select auth.uid()) and uc.company_id = time_entries.company_id
    )
  );

create policy "time_entries: update own for assigned company" on public.time_entries
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.user_companies uc
      where uc.user_id = (select auth.uid()) and uc.company_id = time_entries.company_id
    )
  );

create policy "time_entries: delete own" on public.time_entries
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- week_notes: same rules as time_entries.
create policy "week_notes: read own or admin" on public.week_notes
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "week_notes: insert own for assigned company" on public.week_notes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.user_companies uc
      where uc.user_id = (select auth.uid()) and uc.company_id = week_notes.company_id
    )
  );

create policy "week_notes: update own for assigned company" on public.week_notes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.user_companies uc
      where uc.user_id = (select auth.uid()) and uc.company_id = week_notes.company_id
    )
  );

create policy "week_notes: delete own" on public.week_notes
  for delete to authenticated
  using (user_id = (select auth.uid()));
