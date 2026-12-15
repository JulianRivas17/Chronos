import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { toISODate, weekDays } from '../lib/week'
import { AppError } from '../lib/errors'
import { isTranslationKey } from '../i18n/translations'
import type { MyTask, Profile, ReportEntry, Role, TimeLine } from '../domain/types'
import type { Repository } from './repository'

const UNIQUE_VIOLATION = '23505'
const CHECK_VIOLATION = '23514'
/** The API returns at most this many rows per request. */
const PAGE_SIZE = 1000

/** Throws a readable Error when a Supabase call failed. */
function check(error: PostgrestError | Error | null): void {
  if (error) throw new Error(error.message)
}

interface ProfileRow {
  id: string
  email: string
  full_name: string
  role: string
}

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role as Role
  }
}

async function loadProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', userId)
    .single()
  check(error)
  return toProfile(data!)
}

export const supabaseRepository: Repository = {
  // ---------------------------------------------------------------- Auth

  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })
    if (error) throw new AppError('login.invalidCredentials')
    return loadProfile(data.user.id)
  },

  async signOut() {
    const { error } = await supabase.auth.signOut()
    check(error)
  },

  async getCurrentProfile() {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return null
    return loadProfile(data.session.user.id)
  },

  // ---------------------------------------------------------- Companies

  async listCompanies() {
    const { data, error } = await supabase.from('companies').select('id, name').order('name')
    check(error)
    return data ?? []
  },

  async createCompany(name) {
    const { error } = await supabase.from('companies').insert({ name: name.trim() })
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('companies.alreadyExists')
    check(error)
  },

  async renameCompany(id, name) {
    const { error } = await supabase.from('companies').update({ name: name.trim() }).eq('id', id)
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('companies.alreadyExists')
    check(error)
  },

  async deleteCompany(id) {
    const { error } = await supabase.from('companies').delete().eq('id', id)
    check(error)
  },

  async companyHasHours(id) {
    const { count, error } = await supabase
      .from('time_entries')
      .select('id, tasks!inner(projects!inner(company_id))', { count: 'exact', head: true })
      .eq('tasks.projects.company_id', id)
    check(error)
    return (count ?? 0) > 0
  },

  // ------------------------------------------------ Projects and members

  async listProjects() {
    const { data, error } = await supabase
      .from('projects')
      .select('id, company_id, name')
      .order('name')
    check(error)
    return (data ?? []).map((row) => ({ id: row.id, companyId: row.company_id, name: row.name }))
  },

  async createProject(companyId, name) {
    const { error } = await supabase
      .from('projects')
      .insert({ company_id: companyId, name: name.trim() })
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('projects.alreadyExists')
    check(error)
  },

  async renameProject(id, name) {
    const { error } = await supabase.from('projects').update({ name: name.trim() }).eq('id', id)
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('projects.alreadyExists')
    check(error)
  },

  async deleteProject(id) {
    const { error } = await supabase.from('projects').delete().eq('id', id)
    check(error)
  },

  async projectHasHours(id) {
    const { count, error } = await supabase
      .from('time_entries')
      .select('id, tasks!inner(project_id)', { count: 'exact', head: true })
      .eq('tasks.project_id', id)
    check(error)
    return (count ?? 0) > 0
  },

  async listProjectMembers() {
    const { data, error } = await supabase.from('project_members').select('project_id, user_id')
    check(error)
    return (data ?? []).map((row) => ({ projectId: row.project_id, userId: row.user_id }))
  },

  async addProjectMember(projectId, userId) {
    const { error } = await supabase
      .from('project_members')
      .insert({ project_id: projectId, user_id: userId })
    check(error)
  },

  async removeProjectMember(projectId, userId) {
    // The database also drops the user's assignments to this project's tasks.
    const { error } = await supabase
      .from('project_members')
      .delete()
      .eq('project_id', projectId)
      .eq('user_id', userId)
    check(error)
  },

  // ------------------------------------------------ Tasks and assignees

  async listTasks(projectId) {
    const { data, error } = await supabase
      .from('tasks')
      .select('id, project_id, name')
      .eq('project_id', projectId)
      .order('name')
    check(error)
    return (data ?? []).map((row) => ({ id: row.id, projectId: row.project_id, name: row.name }))
  },

  async createTask(projectId, name) {
    const { error } = await supabase
      .from('tasks')
      .insert({ project_id: projectId, name: name.trim() })
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('tasks.alreadyExists')
    check(error)
  },

  async renameTask(id, name) {
    const { error } = await supabase.from('tasks').update({ name: name.trim() }).eq('id', id)
    if (error?.code === UNIQUE_VIOLATION) throw new AppError('tasks.alreadyExists')
    check(error)
  },

  async deleteTask(id) {
    const { error } = await supabase.from('tasks').delete().eq('id', id)
    check(error)
  },

  async taskHasHours(id) {
    const { count, error } = await supabase
      .from('time_entries')
      .select('id', { count: 'exact', head: true })
      .eq('task_id', id)
    check(error)
    return (count ?? 0) > 0
  },

  async listTaskAssignees(projectId) {
    const { data, error } = await supabase
      .from('task_assignees')
      .select('task_id, user_id')
      .eq('project_id', projectId)
    check(error)
    return (data ?? []).map((row) => ({ taskId: row.task_id, userId: row.user_id }))
  },

  async assignTask(taskId, projectId, userId) {
    const { error } = await supabase
      .from('task_assignees')
      .insert({ task_id: taskId, project_id: projectId, user_id: userId })
    check(error)
  },

  async unassignTask(taskId, userId) {
    const { error } = await supabase
      .from('task_assignees')
      .delete()
      .eq('task_id', taskId)
      .eq('user_id', userId)
    check(error)
  },

  // --------------------------------------------------------------- Users

  async listUsers() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role')
      .order('full_name')
    check(error)
    return (data ?? []).map(toProfile)
  },

  async createUser(user) {
    // Creating auth users needs the secret key, so it runs in an Edge Function.
    const { error } = await supabase.functions.invoke('create-user', { body: user })
    if (error) {
      // The function answers { code, error }; the code maps to a translated message.
      const body = await error.context?.json?.().catch(() => null)
      const key = `createUser.${body?.code}`
      if (isTranslationKey(key)) throw new AppError(key)
      throw new Error(body?.error ?? error.message)
    }
  },

  // ----------------------------------------------------------- Dashboard

  async listReportEntries(from, to) {
    const entries: ReportEntry[] = []
    // Page through the results: a year of hours can be more than one page.
    for (let start = 0; ;) {
      const { data, error } = await supabase
        .from('time_entries')
        .select(
          'id, entry_date, hours, user_id, task:tasks(project:projects(id, name, company:companies(name)))'
        )
        .gte('entry_date', from)
        .lte('entry_date', to)
        .order('id')
        .range(start, start + PAGE_SIZE - 1)
      check(error)
      for (const row of data ?? []) {
        const project = row.task?.project
        entries.push({
          date: row.entry_date,
          hours: Number(row.hours),
          userId: row.user_id,
          projectId: project?.id ?? '',
          projectName: project?.name ?? '',
          companyName: project?.company?.name ?? ''
        })
      }
      if (!data?.length) return entries
      start += data.length
    }
  },

  // ----------------------------------------------------------- Timesheet

  async listMyTasks(userId) {
    // Every task of the user's projects, flagged with whether it is assigned to them.
    const [projects, assignments] = await Promise.all([
      supabase
        .from('project_members')
        .select('project:projects(name, company:companies(name), tasks(id, name))')
        .eq('user_id', userId),
      supabase.from('task_assignees').select('task_id').eq('user_id', userId)
    ])
    check(projects.error)
    check(assignments.error)

    const assigned = new Set((assignments.data ?? []).map((row) => row.task_id))
    const tasks: MyTask[] = []
    for (const { project } of projects.data ?? []) {
      if (!project) continue
      for (const task of project.tasks) {
        tasks.push({
          id: task.id,
          name: task.name,
          projectName: project.name,
          companyName: project.company?.name ?? '',
          assigned: assigned.has(task.id)
        })
      }
    }
    return tasks.sort(
      (a, b) =>
        a.companyName.localeCompare(b.companyName) ||
        a.projectName.localeCompare(b.projectName) ||
        a.name.localeCompare(b.name)
    )
  },

  async getWeek(userId, weekStart) {
    const days = weekDays(new Date(`${weekStart}T00:00:00`)).map(toISODate)

    const { data, error } = await supabase
      .from('time_entries')
      .select('task_id, entry_date, hours, description')
      .eq('user_id', userId)
      .gte('entry_date', days[0])
      .lte('entry_date', days[6])
    check(error)

    // Entries with the same task and description form one line of the grid.
    const lines = new Map<string, TimeLine>()
    for (const entry of data ?? []) {
      const key = `${entry.task_id}|${entry.description}`
      let line = lines.get(key)
      if (!line) {
        line = {
          taskId: entry.task_id,
          description: entry.description,
          hours: [0, 0, 0, 0, 0, 0, 0]
        }
        lines.set(key, line)
      }
      line.hours[days.indexOf(entry.entry_date)] += Number(entry.hours)
    }
    return [...lines.values()]
  },

  async saveWeek(weekStart, lines) {
    // One database function call: delete + insert run in a single transaction.
    const { error } = await supabase.rpc('save_week', {
      p_week_start: weekStart,
      p_lines: lines.map((line) => ({
        task_id: line.taskId,
        description: line.description,
        hours: line.hours
      }))
    })
    if (error?.code === CHECK_VIOLATION && error.message.includes('per day')) {
      throw new AppError('timesheet.dayOverLimit')
    }
    if (error?.code === CHECK_VIOLATION && error.message.includes('not assigned')) {
      throw new AppError('timesheet.taskNotAssigned')
    }
    check(error)
  }
}
