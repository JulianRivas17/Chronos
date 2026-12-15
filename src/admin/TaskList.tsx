import { useState, type FormEvent } from 'react'
import type { Task, TaskAssignee } from '../domain/types'
import { useI18n } from '../i18n/I18nProvider'
import { MultiSelect, type Option } from '../ui/MultiSelect'

interface Props {
  tasks: Task[]
  assignees: TaskAssignee[]
  /** Only project members can be assigned. */
  memberOptions: Option[]
  /** Resolve true when the change was saved. */
  onCreate: (name: string) => Promise<boolean>
  onRename: (task: Task, name: string) => Promise<boolean>
  onDelete: (task: Task) => void
  onAssign: (taskId: string, userId: string) => void
  onUnassign: (taskId: string, userId: string) => void
}

/** A project's tasks, each with the people assigned to it. Holds only form state. */
export function TaskList({
  tasks,
  assignees,
  memberOptions,
  onCreate,
  onRename,
  onDelete,
  onAssign,
  onUnassign
}: Props) {
  const { t } = useI18n()
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!newName.trim()) return
    if (await onCreate(newName)) setNewName('')
  }

  async function handleRename(event: FormEvent, task: Task) {
    event.preventDefault()
    if (!editingName.trim()) return
    if (await onRename(task, editingName)) setEditingId(null)
  }

  const assigneesOf = (taskId: string) =>
    assignees.filter((a) => a.taskId === taskId).map((a) => a.userId)

  return (
    <>
      <form className="row" onSubmit={handleCreate}>
        <input
          placeholder={t('tasks.newPlaceholder')}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit">{t('tasks.add')}</button>
      </form>

      {memberOptions.length === 0 && tasks.length > 0 && (
        <p className="hint">{t('tasks.noMembers')}</p>
      )}

      {tasks.length === 0 ? (
        <p className="muted">{t('tasks.empty')}</p>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <li key={task.id}>
              {task.id === editingId ? (
                <form className="row" onSubmit={(e) => handleRename(e, task)}>
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                    autoFocus
                  />
                  <button type="submit">{t('common.save')}</button>
                  <button type="button" className="secondary" onClick={() => setEditingId(null)}>
                    {t('common.cancel')}
                  </button>
                </form>
              ) : (
                <div className="task-header">
                  <strong>{task.name}</strong>
                  <span className="row">
                    <button
                      className="secondary"
                      onClick={() => {
                        setEditingId(task.id)
                        setEditingName(task.name)
                      }}
                    >
                      {t('tasks.rename')}
                    </button>
                    <button className="danger" onClick={() => onDelete(task)}>
                      {t('tasks.delete')}
                    </button>
                  </span>
                </div>
              )}
              <MultiSelect
                options={memberOptions}
                selected={assigneesOf(task.id)}
                onAdd={(userId) => onAssign(task.id, userId)}
                onRemove={(userId) => onUnassign(task.id, userId)}
                label={t('tasks.assigneesOf', { task: task.name })}
                placeholder={t('tasks.assigneesPlaceholder')}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
