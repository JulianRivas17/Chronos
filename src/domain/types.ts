export type Role = 'admin' | 'user'

export interface Profile {
  id: string
  email: string
  fullName: string
  role: Role
}

export interface NewUser {
  email: string
  password: string
  fullName: string
  role: Role
}

export interface Company {
  id: string
  name: string
}

/** A project belongs to one company and groups tasks and the people working on them. */
export interface Project {
  id: string
  companyId: string
  name: string
}

export interface ProjectMember {
  projectId: string
  userId: string
}

/** A task of a project. Only its assignees can log hours on it. */
export interface Task {
  id: string
  projectId: string
  name: string
}

export interface TaskAssignee {
  taskId: string
  userId: string
}

/** A task as the signed-in user sees it, with the project and company it belongs to. */
export interface MyTask {
  id: string
  name: string
  projectName: string
  companyName: string
  /** False when the user still sees the task (member of its project) but may not log hours on it. */
  assigned: boolean
}

/** One line of the weekly grid: a task, a description and 7 daily hours (Monday first). */
export interface TimeLine {
  taskId: string
  description: string
  hours: number[]
}

/** One logged entry, with what the dashboard groups it by. */
export interface ReportEntry {
  date: string
  hours: number
  userId: string
  projectId: string
  projectName: string
  companyName: string
}
