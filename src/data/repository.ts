import type {
  Company,
  MyTask,
  NewUser,
  Profile,
  Project,
  ReportEntry,
  ProjectMember,
  Task,
  TaskAssignee,
  TimeLine
} from '../domain/types'

/**
 * Everything the UI needs from the backend.
 * The UI only talks to this interface, never to Supabase directly.
 */
export interface Repository {
  // Auth
  signIn(email: string, password: string): Promise<Profile>
  signOut(): Promise<void>
  getCurrentProfile(): Promise<Profile | null>

  // Companies (admin)
  listCompanies(): Promise<Company[]>
  createCompany(name: string): Promise<void>
  renameCompany(id: string, name: string): Promise<void>
  deleteCompany(id: string): Promise<void>
  companyHasHours(id: string): Promise<boolean>

  // Projects and their members (admin)
  listProjects(): Promise<Project[]>
  createProject(companyId: string, name: string): Promise<void>
  renameProject(id: string, name: string): Promise<void>
  deleteProject(id: string): Promise<void>
  projectHasHours(id: string): Promise<boolean>
  listProjectMembers(): Promise<ProjectMember[]>
  addProjectMember(projectId: string, userId: string): Promise<void>
  /** Also removes the user's task assignments in that project. */
  removeProjectMember(projectId: string, userId: string): Promise<void>

  // Tasks and their assignees (admin)
  listTasks(projectId: string): Promise<Task[]>
  createTask(projectId: string, name: string): Promise<void>
  renameTask(id: string, name: string): Promise<void>
  deleteTask(id: string): Promise<void>
  taskHasHours(id: string): Promise<boolean>
  listTaskAssignees(projectId: string): Promise<TaskAssignee[]>
  /** The user must already be a member of the task's project. */
  assignTask(taskId: string, projectId: string, userId: string): Promise<void>
  unassignTask(taskId: string, userId: string): Promise<void>

  // Users (admin)
  listUsers(): Promise<Profile[]>
  createUser(user: NewUser): Promise<void>

  // Dashboard (admin). Dates are YYYY-MM-DD, both included.
  listReportEntries(from: string, to: string): Promise<ReportEntry[]>

  // Timesheet (user). weekStart is a Monday as YYYY-MM-DD.
  listMyTasks(userId: string): Promise<MyTask[]>
  getWeek(userId: string, weekStart: string): Promise<TimeLine[]>
  /** Replaces the user's week on their assigned tasks. Hours on other tasks are kept. */
  saveWeek(weekStart: string, lines: TimeLine[]): Promise<void>
}
