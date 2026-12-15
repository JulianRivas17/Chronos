import { useEffect, useMemo, useState } from 'react'
import { repository } from '../data'
import type { Profile, ReportEntry } from '../domain/types'
import { errorMessage } from '../lib/errors'
import {
  countDistinct,
  hoursBy,
  hoursByWeek,
  periodRange,
  topWithOther,
  type Period,
  type Total
} from '../lib/report'
import { toISODate } from '../lib/week'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { Loading } from '../ui/Loading'
import { BarList, ColumnChart, StatTile } from './charts'

const periods: Period[] = ['4w', '12w', 'year']
/** Bars per ranking before the rest folds into "Other". */
const TOP_ROWS = 6

/** Container: loads the period's hours and turns them into numbers for the charts. */
export function DashboardPanel() {
  const { t, locale } = useI18n()
  const toast = useToast()
  const [period, setPeriod] = useState<Period>('12w')
  const [entries, setEntries] = useState<ReportEntry[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

  const { from, to } = useMemo(() => periodRange(period, new Date()), [period])

  useEffect(() => {
    // Ignore the answer of a period the user already left.
    let current = true
    setLoading(true)
    setEntries([])
    Promise.all([
      repository.listReportEntries(toISODate(from), toISODate(to)),
      repository.listUsers()
    ])
      .then(([e, u]) => {
        if (!current) return
        setEntries(e)
        setUsers(u)
      })
      .catch((e) => current && toast.error(errorMessage(e, t)))
      .finally(() => current && setLoading(false))
    return () => {
      current = false
    }
  }, [from, to])

  const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const hours = (value: number) => `${numberFormat.format(value)} h`
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  const weekDate = (week: string) => dayMonth.format(new Date(`${week}T00:00:00`))

  const weeks = hoursByWeek(entries, from, to)
  const total = entries.reduce((sum, entry) => sum + entry.hours, 0)
  const userName = new Map(users.map((user) => [user.id, user.fullName || user.email]))
  const byProject = topWithOther(
    hoursBy(
      entries,
      (entry) => entry.projectId,
      (entry) => `${entry.companyName} · ${entry.projectName}`
    ),
    TOP_ROWS,
    t('dashboard.other')
  )
  const byPerson = topWithOther(
    hoursBy(
      entries,
      (entry) => entry.userId,
      (entry) => userName.get(entry.userId) ?? '—'
    ),
    TOP_ROWS,
    t('dashboard.other')
  )
  // Few labels on long periods so they never overlap.
  const labelEvery = Math.ceil(weeks.length / 8)
  const describeWeek = (week: Total) =>
    t('dashboard.weekTooltip', { date: weekDate(week.key), hours: hours(week.hours) })

  return (
    <section className="card dashboard">
      <div className="dashboard-header">
        <h2>{t('admin.dashboard')}</h2>
        <div className="segmented" role="group" aria-label={t('dashboard.period')}>
          {periods.map((name) => (
            <button
              key={name}
              className={period === name ? 'active' : ''}
              aria-pressed={period === name}
              onClick={() => setPeriod(name)}
            >
              {t(`dashboard.period.${name}`)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : entries.length === 0 ? (
        <p className="muted">{t('dashboard.empty')}</p>
      ) : (
        <>
          <div className="stat-row">
            <StatTile label={t('dashboard.totalHours')} value={hours(total)} />
            <StatTile label={t('dashboard.avgPerWeek')} value={hours(total / weeks.length)} />
            <StatTile
              label={t('dashboard.activePeople')}
              value={String(countDistinct(entries, (entry) => entry.userId))}
            />
            <StatTile
              label={t('dashboard.activeProjects')}
              value={String(countDistinct(entries, (entry) => entry.projectId))}
            />
          </div>

          <ColumnChart
            title={t('dashboard.byWeek')}
            columns={weeks}
            axisLabel={(week, index) => (index % labelEvery === 0 ? weekDate(week.key) : null)}
            describe={describeWeek}
            format={(value) => numberFormat.format(value)}
          />
          <details className="chart-data">
            <summary>{t('dashboard.showData')}</summary>
            <table>
              <thead>
                <tr>
                  <th>{t('dashboard.week')}</th>
                  <th>{t('dashboard.hours')}</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.key}>
                    <td>{weekDate(week.key)}</td>
                    <td>{hours(week.hours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>

          <div className="chart-row">
            <BarList
              title={t('dashboard.byProject')}
              rows={byProject}
              format={hours}
              empty={t('dashboard.empty')}
            />
            <BarList
              title={t('dashboard.byPerson')}
              rows={byPerson}
              format={hours}
              empty={t('dashboard.empty')}
            />
          </div>
        </>
      )}
    </section>
  )
}
