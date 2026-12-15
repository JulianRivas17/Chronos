import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { repository } from '../data'
import type { MyTask, Profile, TimeLine } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/ConfirmDialog'
import { Loading, Spinner } from '../ui/Loading'
import { addDays, formatDay, formatRange, startOfWeek, toISODate, weekDays } from '../lib/week'
import { toCsv } from '../lib/csv'
import { desktop, type MenuCommand } from '../desktop'

const MAX_HOURS_PER_DAY = 24
const MAX_DESCRIPTION_LENGTH = 500

/** What the user is typing: raw text per cell, so partial input like '7,' survives. */
interface Draft {
  taskId: string
  description: string
  hours: string[]
}

function toDraft(line: TimeLine): Draft {
  return {
    taskId: line.taskId,
    description: line.description,
    hours: line.hours.map((h) => (h === 0 ? '' : String(h)))
  }
}

const emptyDraft: Draft = { taskId: '', description: '', hours: ['', '', '', '', '', '', ''] }

/** '' -> 0, '7.5' or '7,5' -> 7.5. Returns null when the value is not valid. */
function parseHours(text: string): number | null {
  const value = text.trim().replace(',', '.')
  if (value === '') return 0
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(value)) return null
  const hours = Number(value)
  return hours <= MAX_HOURS_PER_DAY ? hours : null
}

function formatTotal(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(2)
}

/** Assigned tasks grouped as 'Company · Project', for the task select. */
function groupByProject(tasks: MyTask[]): [string, MyTask[]][] {
  const groups = new Map<string, MyTask[]>()
  for (const task of tasks) {
    const label = `${task.companyName} · ${task.projectName}`
    groups.set(label, [...(groups.get(label) ?? []), task])
  }
  return [...groups.entries()]
}

export function TimesheetPage({ profile }: { profile: Profile }) {
  const { t, locale } = useI18n()
  const toast = useToast()
  const confirm = useConfirm()
  const tableRef = useRef<HTMLTableElement>(null)
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [myTasks, setMyTasks] = useState<MyTask[]>([])
  const [lines, setLines] = useState<TimeLine[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  // The user's tasks and this week's lines.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    Promise.all([
      repository.listMyTasks(profile.id),
      repository.getWeek(profile.id, toISODate(weekStart))
    ])
      .then(([taskList, weekLines]) => {
        if (cancelled) return
        const order = (id: string) => taskList.findIndex((task) => task.id === id)
        const sorted = [...weekLines].sort(
          (a, b) => order(a.taskId) - order(b.taskId) || a.description.localeCompare(b.description)
        )
        setMyTasks(taskList)
        setLines(sorted)
        setDrafts(sorted.map(toDraft))
      })
      .catch((e) => !cancelled && setLoadError(errorMessage(e, t)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [profile.id, weekStart])

  const days = weekDays(weekStart)
  const today = toISODate(new Date())
  const assignedTasks = myTasks.filter((task) => task.assigned)
  const assignedIds = new Set(assignedTasks.map((task) => task.id))

  /** Lines on tasks the user no longer has: kept as history, shown read only. */
  const isLocked = (draft: Draft) => draft.taskId !== '' && !assignedIds.has(draft.taskId)

  function taskLabel(taskId: string): string {
    const task = myTasks.find((item) => item.id === taskId)
    return task ? `${task.name} (${task.projectName})` : t('timesheet.unknownTask')
  }

  /** Column class: highlights today and tones down the weekend. */
  function dayClass(day: Date): string {
    const classes = ['center']
    if (day.getDay() === 0 || day.getDay() === 6) classes.push('weekend')
    if (toISODate(day) === today) classes.push('today')
    return classes.join(' ')
  }

  const parsed = drafts.map((draft) => draft.hours.map(parseHours))
  const lineTotals = parsed.map((hours) => hours.reduce<number>((sum, h) => sum + (h ?? 0), 0))
  const dayTotals = days.map((_, i) => parsed.reduce((sum, hours) => sum + (hours[i] ?? 0), 0))
  const weekTotal = lineTotals.reduce((sum, total) => sum + total, 0)

  const lineKeys = drafts.map((draft) => `${draft.taskId}|${draft.description.trim()}`)
  const hasInvalidCell = parsed.some((hours) => hours.includes(null))
  const hasDayOverLimit = dayTotals.some((total) => total > MAX_HOURS_PER_DAY)
  const hasMissingTask = drafts.some((draft) => !draft.taskId)
  const hasDuplicateLine = new Set(lineKeys).size !== lineKeys.length
  const canSave = !hasInvalidCell && !hasDayOverLimit && !hasMissingTask && !hasDuplicateLine
  const isDirty = JSON.stringify(drafts) !== JSON.stringify(lines.map(toDraft))

  function updateDraft(index: number, change: Partial<Draft>) {
    setDrafts((current) =>
      current.map((draft, i) => (i === index ? { ...draft, ...change } : draft))
    )
  }

  function updateHours(index: number, dayIndex: number, value: string) {
    updateDraft(index, { hours: drafts[index].hours.map((h, d) => (d === dayIndex ? value : h)) })
  }

  function addLine() {
    setDrafts((current) => [...current, emptyDraft])
  }

  function removeLine(index: number) {
    setDrafts((current) => current.filter((_, i) => i !== index))
  }

  // Warn before closing or reloading the tab with unsaved changes.
  useEffect(() => {
    if (!isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  async function goToWeek(start: Date) {
    if (saving) return
    if (isDirty) {
      const leave = await confirm({
        message: t('timesheet.confirmLeave'),
        confirmLabel: t('timesheet.leave'),
        danger: true
      })
      if (!leave) return
    }
    setWeekStart(start)
  }

  /** Moves focus from a cell in one direction, skipping read-only cells. */
  function moveFocus(row: number, day: number, rowStep: number, dayStep: number) {
    for (
      let r = row + rowStep, d = day + dayStep;
      r >= 0 && r < drafts.length && d >= 0 && d < 7;
      r += rowStep, d += dayStep
    ) {
      const cell = tableRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${d}"]`)
      if (cell && !cell.disabled) {
        cell.focus()
        return
      }
    }
  }

  /** Spreadsheet-like movement: arrows and Enter move between cells. */
  function handleCellKeyDown(event: KeyboardEvent<HTMLInputElement>, r: number, d: number) {
    const input = event.currentTarget
    const atStart = input.selectionStart === 0
    const atEnd = input.selectionEnd === input.value.length
    const moves: Record<string, [number, number] | null> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      Enter: event.shiftKey ? [-1, 0] : [1, 0],
      ArrowLeft: atStart ? [0, -1] : null,
      ArrowRight: atEnd ? [0, 1] : null
    }
    const step = moves[event.key]
    if (!step) return
    event.preventDefault()
    moveFocus(r, d, step[0], step[1])
  }

  function handleShortcut(event: KeyboardEvent) {
    // On the desktop, the native menu owns Ctrl+S.
    if (desktop) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      handleSave()
    }
  }

  async function handleSave() {
    if (loading || loadError || !isDirty || saving || !canSave) return
    const updated: TimeLine[] = drafts.map((draft, i) => ({
      taskId: draft.taskId,
      description: draft.description.trim(),
      hours: parsed[i].map((h) => h ?? 0)
    }))
    // Locked lines are history: the database keeps them, so they are not sent.
    const editable = updated.filter((_, i) => !isLocked(drafts[i]))
    setSaving(true)
    try {
      await repository.saveWeek(toISODate(weekStart), editable)
      // Lines without hours are not stored, so they disappear after saving.
      const saved = updated.filter(
        (line, i) => isLocked(drafts[i]) || line.hours.some((h) => h > 0)
      )
      setLines(saved)
      setDrafts(saved.map(toDraft))
      toast.success(t('timesheet.saved'))
      const savedTotal = saved.reduce((sum, line) => sum + line.hours.reduce((a, h) => a + h, 0), 0)
      desktop?.notify(
        t('app.title'),
        t('timesheet.savedNotification', { hours: formatTotal(savedTotal) })
      )
    } catch (e) {
      toast.error(errorMessage(e, t))
    } finally {
      setSaving(false)
    }
  }

  // --------------------------------------------------------- Desktop only

  /** The saved week as CSV: one row per line, one column per day. */
  function weekCsv(): string {
    const header = [
      t('timesheet.company'),
      t('timesheet.project'),
      t('timesheet.task'),
      t('timesheet.description'),
      ...days.map(toISODate),
      t('timesheet.total')
    ]
    const rows = lines.map((line) => {
      const task = myTasks.find((item) => item.id === line.taskId)
      return [
        task?.companyName ?? '',
        task?.projectName ?? '',
        task?.name ?? t('timesheet.unknownTask'),
        line.description,
        ...line.hours,
        // Rounded so float sums never print as 0.30000000000000004.
        Math.round(line.hours.reduce((sum, h) => sum + h, 0) * 100) / 100
      ]
    })
    return toCsv([header, ...rows])
  }

  async function exportWeek() {
    if (!desktop || loading || loadError) return
    try {
      const exported = await desktop.exportCsv(`chronos-${toISODate(weekStart)}`, weekCsv())
      if (exported) toast.success(t('timesheet.exported'))
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  // Native menu commands. The ref lets the listener, set up once, use the latest state.
  const runCommand = useRef<(command: MenuCommand) => void>(() => {})
  runCommand.current = (command) => {
    if (command === 'save') handleSave()
    if (command === 'export') exportWeek()
    if (command === 'previous-week') goToWeek(addDays(weekStart, -7))
    if (command === 'this-week') goToWeek(startOfWeek(new Date()))
    if (command === 'next-week') goToWeek(addDays(weekStart, 7))
  }
  useEffect(() => desktop?.onMenuCommand((command) => runCommand.current(command)), [])

  // Tray: today's saved hours, whenever the week on screen includes today.
  useEffect(() => {
    const todayIndex = days.findIndex((day) => toISODate(day) === today)
    if (todayIndex === -1) return
    desktop?.setTodayHours(lines.reduce((sum, line) => sum + line.hours[todayIndex], 0))
  }, [lines])

  // Friday reminder, once a day, if this week still has no hours.
  useEffect(() => {
    if (!desktop || loading || loadError) return
    const isThisWeek = toISODate(weekStart) === toISODate(startOfWeek(new Date()))
    const reminderKey = `reminded:${today}`
    if (!isThisWeek || new Date().getDay() !== 5 || lines.length > 0) return
    if (localStorage.getItem(reminderKey)) return
    localStorage.setItem(reminderKey, '1')
    desktop.notify(t('timesheet.reminderTitle'), t('timesheet.reminderBody'))
  }, [loading])

  return (
    <section className="card" onKeyDown={handleShortcut}>
      <div className="week-nav">
        <button
          className="secondary"
          disabled={saving}
          onClick={() => goToWeek(addDays(weekStart, -7))}
        >
          {t('timesheet.previous')}
        </button>
        <button
          className="secondary"
          disabled={saving}
          onClick={() => goToWeek(startOfWeek(new Date()))}
        >
          {t('timesheet.today')}
        </button>
        <button
          className="secondary"
          disabled={saving}
          onClick={() => goToWeek(addDays(weekStart, 7))}
        >
          {t('timesheet.next')}
        </button>
        <h2>{formatRange(weekStart, locale)}</h2>
      </div>

      {loading ? (
        <Loading />
      ) : loadError ? (
        <p className="error">{loadError}</p>
      ) : (
        <>
          {drafts.length === 0 ? (
            <p className="muted">
              {assignedTasks.length === 0 ? t('timesheet.noTasks') : t('timesheet.noLines')}
            </p>
          ) : (
            <div className="table-wrap">
              <table ref={tableRef} className="table timesheet">
                <thead>
                  <tr>
                    <th>{t('timesheet.task')}</th>
                    <th>{t('timesheet.description')}</th>
                    {days.map((day) => (
                      <th key={day.toISOString()} className={dayClass(day)}>
                        {formatDay(day, locale)}
                      </th>
                    ))}
                    <th className="center">{t('timesheet.total')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {drafts.map((draft, r) => {
                    const locked = isLocked(draft)
                    return (
                      <tr key={r} className={locked ? 'locked' : undefined}>
                        <td className="task-cell">
                          {locked ? (
                            <span className="locked-task">
                              {taskLabel(draft.taskId)}
                              <small>{t('timesheet.lockedLine')}</small>
                            </span>
                          ) : (
                            <select
                              aria-label={t('timesheet.task')}
                              value={draft.taskId}
                              onChange={(e) => updateDraft(r, { taskId: e.target.value })}
                            >
                              <option value="" disabled>
                                {t('timesheet.chooseTask')}
                              </option>
                              {groupByProject(assignedTasks).map(([group, tasks]) => (
                                <optgroup key={group} label={group}>
                                  {tasks.map((task) => (
                                    <option key={task.id} value={task.id}>
                                      {task.name}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="description-cell">
                          <input
                            aria-label={t('timesheet.description')}
                            placeholder={t('timesheet.descriptionPlaceholder')}
                            maxLength={MAX_DESCRIPTION_LENGTH}
                            value={draft.description}
                            disabled={locked}
                            onChange={(e) => updateDraft(r, { description: e.target.value })}
                          />
                        </td>
                        {days.map((day, d) => (
                          <td key={day.toISOString()} className={dayClass(day)}>
                            <input
                              className={parsed[r][d] === null ? 'hours invalid' : 'hours'}
                              inputMode="decimal"
                              data-cell={`${r}-${d}`}
                              disabled={locked}
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={(e) => handleCellKeyDown(e, r, d)}
                              aria-label={formatDay(day, locale)}
                              value={draft.hours[d]}
                              onChange={(e) => updateHours(r, d, e.target.value)}
                            />
                          </td>
                        ))}
                        <td className="center total">{formatTotal(lineTotals[r])}</td>
                        <td>
                          {!locked && (
                            <button
                              className="danger remove-line"
                              aria-label={t('timesheet.removeLine')}
                              title={t('timesheet.removeLine')}
                              onClick={() => removeLine(r)}
                            >
                              ×
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>{t('timesheet.total')}</td>
                    {dayTotals.map((total, d) => (
                      <td
                        key={d}
                        className={total > MAX_HOURS_PER_DAY ? 'center total over' : 'center total'}
                      >
                        {formatTotal(total)}
                      </td>
                    ))}
                    <td className="center total">{formatTotal(weekTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {assignedTasks.length > 0 && (
            <button className="secondary add-line" onClick={addLine}>
              {t('timesheet.addLine')}
            </button>
          )}

          {hasMissingTask && <p className="error">{t('timesheet.missingTask')}</p>}
          {hasDuplicateLine && <p className="error">{t('timesheet.duplicateLine')}</p>}
          {hasInvalidCell && <p className="error">{t('timesheet.invalidHours')}</p>}
          {hasDayOverLimit && <p className="error">{t('timesheet.dayOverLimit')}</p>}

          <div className="row">
            <button onClick={handleSave} disabled={!isDirty || saving || !canSave}>
              {saving && <Spinner />}
              {saving ? t('common.saving') : t('common.save')}
            </button>
            {desktop && (
              <button className="secondary" onClick={exportWeek} disabled={lines.length === 0}>
                {t('timesheet.export')}
              </button>
            )}
            {isDirty && <span className="unsaved">{t('timesheet.unsaved')}</span>}
          </div>
          <p className="hint">{t('timesheet.shortcuts')}</p>
        </>
      )}
    </section>
  )
}
