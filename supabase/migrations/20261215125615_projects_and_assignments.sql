-- Projects live inside companies and tasks live inside projects.
-- Admins add users to projects (members) and assign them tasks (assignees).
-- Users log hours only on the tasks assigned to them.
-- This replaces the direct user-company link (user_companies).
--
-- Existing data is kept: every company with tasks or users gets a "General" project
-- holding its tasks and users, and each of those users is assigned all of its tasks,
-- so nobody loses access when this runs.

-- ---------------------------------------------------------------------------
-- Projects and members
-- ---------------------------------------------------------------------------

create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

-- Project names are unique per company, case-insensitively.
create unique index projects_company_name_unique on public.projects (company_id, lower(name));

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  primary key (project_id, user_id)
);

create index project_members_user_id_idx on public.project_members (user_id);

insert into public.projects (company_id, name)
select c.id, 'General'
from public.companies c
where exists (select 1 from public.tasks t where t.company_id = c.id)
   or exists (select 1 from public.user_companies uc where uc.company_id = c.id);

insert into public.project_members (project_id, user_id)
select p.id, uc.user_id
from public.user_companies uc
join public.projects p on p.company_id = uc.company_id;

-- ---------------------------------------------------------------------------
-- Tasks move from companies to projects
-- ---------------------------------------------------------------------------

-- These depend on tasks.company_id or user_companies; they are recreated below.
drop policy "tasks: read assigned or admin" on public.tasks;
drop policy "companies: read assigned or admin" on public.companies;
drop policy "time_entries: insert own for assigned task" on public.time_entries;
drop policy "time_entries: update own for assigned task" on public.time_entries;
drop policy "time_entries: delete own" on public.time_entries;
drop function public.save_week(uuid, date, jsonb);

alter table public.tasks add column project_id uuid references public.projects (id) on delete cascade;

update public.tasks t
set project_id = p.id
from public.projects p
where p.company_id = t.company_id;

alter table public.tasks alter column project_id set not null;

drop index public.tasks_company_name_unique;
alter table public.tasks drop column company_id;

-- Task names are unique per project, case-insensitively.
create unique index tasks_project_name_unique on public.tasks (project_id, lower(name));

-- Lets task_assignees reference a task together with its project.
alter table public.tasks add constraint tasks_id_project_unique unique (id, project_id);

-- ---------------------------------------------------------------------------
-- Task assignees
-- ---------------------------------------------------------------------------

create table public.task_assignees (
  task_id    uuid not null,
  project_id uuid not null,
  user_id    uuid not null,
  primary key (task_id, user_id),
  foreign key (task_id, project_id)
    references public.tasks (id, project_id) on delete cascade,
  -- Only project members can be assigned. Leaving the project drops their assignments.
  foreign key (project_id, user_id)
    references public.project_members (project_id, user_id) on delete cascade
);

create index task_assignees_user_id_idx on public.task_assignees (user_id);
create index task_assignees_project_user_idx on public.task_assignees (project_id, user_id);

insert into public.task_assignees (task_id, project_id, user_id)
select t.id, t.project_id, m.user_id
from public.tasks t
join public.project_members m on m.project_id = t.project_id;

drop table public.user_companies;

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------

revoke all on public.projects, public.project_members, public.task_assignees from anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, delete on public.project_members, public.task_assignees to authenticated;

alter table public.projects        enable row level security;
alter table public.project_members enable row level security;
alter table public.task_assignees  enable row level security;

-- companies: users read the companies of their projects; admins read all.
create policy "companies: read member or admin" on public.companies
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.projects p
      join public.project_members m on m.project_id = p.id
      where p.company_id = companies.id and m.user_id = (select auth.uid())
    )
  );

-- projects: users read the projects they belong to; admins manage all.
create policy "projects: read member or admin" on public.projects
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.project_members m
      where m.project_id = projects.id and m.user_id = (select auth.uid())
    )
  );

create policy "projects: admin inserts" on public.projects
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "projects: admin updates" on public.projects
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "projects: admin deletes" on public.projects
  for delete to authenticated
  using ((select public.is_admin()));

-- project_members: users read their own memberships; admins manage all.
create policy "project_members: read own or admin" on public.project_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "project_members: admin inserts" on public.project_members
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "project_members: admin deletes" on public.project_members
  for delete to authenticated
  using ((select public.is_admin()));

-- tasks: users read the tasks of their projects (to name past hours too); admins manage all.
create policy "tasks: read member or admin" on public.tasks
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.project_members m
      where m.project_id = tasks.project_id and m.user_id = (select auth.uid())
    )
  );

-- task_assignees: users read their own assignments; admins manage all.
create policy "task_assignees: read own or admin" on public.task_assignees
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "task_assignees: admin inserts" on public.task_assignees
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "task_assignees: admin deletes" on public.task_assignees
  for delete to authenticated
  using ((select public.is_admin()));

-- time_entries: users write their own hours, only on tasks assigned to them.
-- Hours on tasks they no longer have stay as history: not editable, not deletable.
create policy "time_entries: insert own for assigned task" on public.time_entries
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.task_assignees a
      where a.task_id = time_entries.task_id and a.user_id = (select auth.uid())
    )
  );

create policy "time_entries: update own for assigned task" on public.time_entries
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.task_assignees a
      where a.task_id = time_entries.task_id and a.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.task_assignees a
      where a.task_id = time_entries.task_id and a.user_id = (select auth.uid())
    )
  );

create policy "time_entries: delete own for assigned task" on public.time_entries
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.task_assignees a
      where a.task_id = time_entries.task_id and a.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- save_week: replace the caller's week in a single transaction.
-- p_lines: [{ "task_id": uuid, "description": text, "hours": [mon..sun] }]
-- Only hours on tasks still assigned to the caller are replaced. Hours on tasks
-- they no longer have are kept as history and are not editable.
-- Runs as the caller (security invoker), so the RLS policies above still apply.
-- ---------------------------------------------------------------------------

create function public.save_week(p_week_start date, p_lines jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- One save at a time per user, so two parallel saves cannot slip past the 24h-per-day check.
  perform pg_advisory_xact_lock(hashtext((select auth.uid())::text));

  if extract(isodow from p_week_start) <> 1 then
    raise exception 'Week must start on Monday' using errcode = 'check_violation';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_lines) line
    where not exists (
      select 1 from public.task_assignees a
      where a.task_id = (line ->> 'task_id')::uuid and a.user_id = (select auth.uid())
    )
  ) then
    raise exception 'Task not assigned to you' using errcode = 'check_violation';
  end if;

  delete from public.time_entries e
  where e.user_id = (select auth.uid())
    and e.entry_date between p_week_start and p_week_start + 6
    and exists (
      select 1 from public.task_assignees a
      where a.task_id = e.task_id and a.user_id = (select auth.uid())
    );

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

revoke execute on function public.save_week(date, jsonb) from public, anon;
grant execute on function public.save_week(date, jsonb) to authenticated;
