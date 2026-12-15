-- Hours are now logged per task (a per-company catalog managed by admins),
-- with an optional description. Several tasks can share the same day.
-- The weekly note is replaced by the per-line description.
-- Both tables were empty when this ran, so they are recreated instead of altered.

drop table public.week_notes;
drop table public.time_entries;

-- ---------------------------------------------------------------------------
-- Task catalog
-- ---------------------------------------------------------------------------

create table public.tasks (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

-- Task names are unique per company, case-insensitively.
create unique index tasks_company_name_unique on public.tasks (company_id, lower(name));

-- ---------------------------------------------------------------------------
-- Time entries: one row per user + task + day + description
-- ---------------------------------------------------------------------------

create table public.time_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task_id     uuid not null references public.tasks (id) on delete cascade,
  entry_date  date not null,
  hours       numeric(4, 2) not null check (hours > 0 and hours <= 24),
  description text not null default '' check (length(description) <= 500),
  created_at  timestamptz not null default now()
);

create index time_entries_user_date_idx on public.time_entries (user_id, entry_date);
create index time_entries_task_id_idx on public.time_entries (task_id);

-- Same 24h-per-day rule as before (check_daily_hours still exists).
create trigger time_entries_daily_limit_insert
  after insert on public.time_entries
  referencing new table as new_rows
  for each statement execute function public.check_daily_hours();

create trigger time_entries_daily_limit_update
  after update on public.time_entries
  referencing new table as new_rows
  for each statement execute function public.check_daily_hours();

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------

revoke all on public.tasks, public.time_entries from anon;
grant select, insert, update, delete on public.tasks, public.time_entries to authenticated;

alter table public.tasks        enable row level security;
alter table public.time_entries enable row level security;

-- tasks: users read the tasks of their companies; admins manage all.
create policy "tasks: read assigned or admin" on public.tasks
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.user_companies uc
      where uc.company_id = tasks.company_id and uc.user_id = (select auth.uid())
    )
  );

create policy "tasks: admin inserts" on public.tasks
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "tasks: admin updates" on public.tasks
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "tasks: admin deletes" on public.tasks
  for delete to authenticated
  using ((select public.is_admin()));

-- time_entries: users manage their own, only on tasks of companies assigned to them.
create policy "time_entries: read own or admin" on public.time_entries
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "time_entries: insert own for assigned task" on public.time_entries
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.tasks t
      join public.user_companies uc on uc.company_id = t.company_id
      where t.id = time_entries.task_id and uc.user_id = (select auth.uid())
    )
  );

create policy "time_entries: update own for assigned task" on public.time_entries
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.tasks t
      join public.user_companies uc on uc.company_id = t.company_id
      where t.id = time_entries.task_id and uc.user_id = (select auth.uid())
    )
  );

create policy "time_entries: delete own" on public.time_entries
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- save_week: replace the caller's week for one company in a single transaction.
-- p_lines: [{ "task_id": uuid, "description": text, "hours": [mon..sun] }]
-- Runs as the caller (security invoker), so the RLS policies above still apply.
-- ---------------------------------------------------------------------------

create function public.save_week(p_company_id uuid, p_week_start date, p_lines jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'Week must start on Monday' using errcode = 'check_violation';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_lines) line
    left join public.tasks t
      on t.id = (line ->> 'task_id')::uuid and t.company_id = p_company_id
    where t.id is null
  ) then
    raise exception 'Every task must belong to the selected company' using errcode = 'check_violation';
  end if;

  delete from public.time_entries e
  using public.tasks t
  where e.task_id = t.id
    and t.company_id = p_company_id
    and e.user_id = (select auth.uid())
    and e.entry_date between p_week_start and p_week_start + 6;

  insert into public.time_entries (user_id, task_id, entry_date, hours, description)
  select
    (select auth.uid()),
    (line ->> 'task_id')::uuid,
    p_week_start + (day.position - 1)::int,
    day.hours::numeric,
    trim(coalesce(line ->> 'description', ''))
  from jsonb_array_elements(p_lines) line,
       jsonb_array_elements_text(line -> 'hours') with ordinality as day(hours, position)
  where day.position <= 7
    and day.hours::numeric > 0;
end;
$$;

revoke execute on function public.save_week(uuid, date, jsonb) from public, anon;
grant execute on function public.save_week(uuid, date, jsonb) to authenticated;
