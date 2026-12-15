import { useEffect, useRef, useState, type FormEvent } from 'react'
import { repository } from '../data'
import type { Profile, Project, Task, TaskAssignee } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/ConfirmDialog'
import { Loading } from '../ui/Loading'
import { MultiSelect } from '../ui/MultiSelect'
import { TaskList } from './TaskList'

interface Props {
  project: Project
  companyName: string
  users: Profile[]
  onRenamed: () => void
  onDeleted: () => void
}

/** One project: its name, its members and its tasks with their assignees. */
export function ProjectDetail({ project, companyName, users, onRenamed, onDeleted }: Props) {
  const { t } = useI18n()
  const toast = useToast()
  const confirm = useConfirm()
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [assignees, setAssignees] = useState<TaskAssignee[]>([])
  const [loading, setLoading] = useState(true)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(project.name)
  const latestReload = useRef(0)

  /** Only the latest reload updates the screen, so quick consecutive changes never go back in time. */
  async function reload() {
    const id = ++latestReload.current
    const [members, taskList, assigneeList] = await Promise.all([
      repository.listProjectMembers(),
      repository.listTasks(project.id),
      repository.listTaskAssignees(project.id)
    ])
    if (id !== latestReload.current) return
    setMemberIds(members.filter((m) => m.projectId === project.id).map((m) => m.userId))
    setTasks(taskList)
    setAssignees(assigneeList)
  }

  useEffect(() => {
    reload()
      .catch((e) => toast.error(errorMessage(e, t)))
      .finally(() => setLoading(false))
  }, [])

  /** Runs an action and shows its error. Always reloads, so the screen matches the database. */
  async function run(action: () => Promise<void>): Promise<boolean> {
    try {
      await action()
      return true
    } catch (e) {
      toast.error(errorMessage(e, t))
      return false
    } finally {
      await reload().catch(() => {})
    }
  }

  // ------------------------------------------------------------- Project

  async function handleRename(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    const ok = await run(() => repository.renameProject(project.id, name))
    if (!ok) return
    setRenaming(false)
    toast.success(t('projects.renamed'))
    onRenamed()
  }

  async function handleDelete() {
    try {
      const hasHours = await repository.projectHasHours(project.id)
      const confirmed = await confirm({
        message: hasHours
          ? t('projects.confirmDeleteWithHours', { name: project.name })
          : t('projects.confirmDelete', { name: project.name }),
        confirmLabel: t('projects.delete'),
        danger: true
      })
      if (!confirmed) return
      await repository.deleteProject(project.id)
      toast.success(t('projects.deleted'))
      onDeleted()
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  // ------------------------------------------------------------- Members

  function addMember(userId: string) {
    setMemberIds((current) => [...current, userId])
    run(() => repository.addProjectMember(project.id, userId))
  }

  function removeMember(userId: string) {
    // The database also drops their task assignments; mirror that on screen right away.
    setMemberIds((current) => current.filter((id) => id !== userId))
    setAssignees((current) => current.filter((a) => a.userId !== userId))
    run(() => repository.removeProjectMember(project.id, userId))
  }

  // --------------------------------------------------------------- Tasks

  function createTask(taskName: string) {
    return run(async () => {
      await repository.createTask(project.id, taskName)
      toast.success(t('tasks.created'))
    })
  }

  function renameTask(task: Task, taskName: string) {
    return run(async () => {
      await repository.renameTask(task.id, taskName)
      toast.success(t('tasks.renamed'))
    })
  }

  async function deleteTask(task: Task) {
    await run(async () => {
      const hasHours = await repository.taskHasHours(task.id)
      const confirmed = await confirm({
        message: hasHours
          ? t('tasks.confirmDeleteWithHours', { name: task.name })
          : t('tasks.confirmDelete', { name: task.name }),
        confirmLabel: t('tasks.delete'),
        danger: true
      })
      if (!confirmed) return
      await repository.deleteTask(task.id)
      toast.success(t('tasks.deleted'))
    })
  }

  function assign(taskId: string, userId: string) {
    setAssignees((current) => [...current, { taskId, userId }])
    run(() => repository.assignTask(taskId, project.id, userId))
  }

  function unassign(taskId: string, userId: string) {
    setAssignees((current) => current.filter((a) => !(a.taskId === taskId && a.userId === userId)))
    run(() => repository.unassignTask(taskId, userId))
  }

  // -------------------------------------------------------------- Render

  const userOptions = users.map((user) => ({ value: user.id, label: user.fullName || user.email }))
  const memberOptions = userOptions.filter((option) => memberIds.includes(option.value))

  return (
    <>
      <div className="detail-header">
        {renaming ? (
          <form className="row" onSubmit={handleRename}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)}
              autoFocus
            />
            <button type="submit">{t('common.save')}</button>
            <button type="button" className="secondary" onClick={() => setRenaming(false)}>
              {t('common.cancel')}
            </button>
          </form>
        ) : (
          <>
            <div>
              <span className="muted">{companyName}</span>
              <h2>{project.name}</h2>
            </div>
            <span className="row">
              <button
                className="secondary"
                onClick={() => {
                  setName(project.name)
                  setRenaming(true)
                }}
              >
                {t('projects.rename')}
              </button>
              <button className="danger" onClick={handleDelete}>
                {t('projects.delete')}
              </button>
            </span>
          </>
        )}
      </div>

      {loading ? (
        <Loading />
      ) : (
        <>
          <h3>{t('projects.members')}</h3>
          <MultiSelect
            options={userOptions}
            selected={memberIds}
            onAdd={addMember}
            onRemove={removeMember}
            label={t('projects.membersOf', { project: project.name })}
            placeholder={t('projects.membersPlaceholder')}
          />
          <p className="hint">{t('projects.membersHint')}</p>

          <h3>{t('tasks.title')}</h3>
          <TaskList
            tasks={tasks}
            assignees={assignees}
            memberOptions={memberOptions}
            onCreate={createTask}
            onRename={renameTask}
            onDelete={deleteTask}
            onAssign={assign}
            onUnassign={unassign}
          />
        </>
      )}
    </>
  )
}
