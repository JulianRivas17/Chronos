// Presentational chart components: they get plain numbers and draw them, nothing else.
// Plain HTML + CSS, so they follow the light and dark themes through the same tokens.
import { niceMax, type Total } from '../lib/report'

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}

interface ColumnChartProps {
  title: string
  columns: Total[]
  /** Text under each column; columns without one stay unlabeled to avoid crowding. */
  axisLabel: (column: Total, index: number) => string | null
  /** Tooltip and accessible name of each column. */
  describe: (column: Total) => string
  format: (hours: number) => string
}

/** Vertical columns over time, one series, with a 0 / half / max scale. */
export function ColumnChart({ title, columns, axisLabel, describe, format }: ColumnChartProps) {
  const max = niceMax(Math.max(...columns.map((column) => column.hours)))
  const ticks = [max, max / 2, 0]

  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      <div className="column-chart">
        <div className="y-axis" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick}>{format(tick)}</span>
          ))}
        </div>
        <div className="plot">
          {ticks.map((tick) => (
            <span key={tick} className="gridline" style={{ bottom: `${(tick / max) * 100}%` }} />
          ))}
          {columns.map((column) => {
            const height = (column.hours / max) * 100
            return (
              <div
                key={column.key}
                className="column-slot"
                tabIndex={0}
                aria-label={describe(column)}
              >
                {column.hours > 0 && <span className="column" style={{ height: `${height}%` }} />}
                <span className="tooltip" role="tooltip" style={{ bottom: `${height}%` }}>
                  {describe(column)}
                </span>
              </div>
            )
          })}
        </div>
        <div className="x-axis" aria-hidden="true">
          {columns.map((column, index) => (
            <span key={column.key}>{axisLabel(column, index)}</span>
          ))}
        </div>
      </div>
    </figure>
  )
}

interface BarListProps {
  title: string
  rows: Total[]
  format: (hours: number) => string
  empty: string
}

/** Horizontal bars, largest first, each labeled with its name and value. */
export function BarList({ title, rows, format, empty }: BarListProps) {
  const max = Math.max(...rows.map((row) => row.hours), 0)

  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      {rows.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="bar-list">
          {rows.map((row) => (
            <li key={row.key}>
              <span className="bar-label" title={row.label}>
                {row.label}
              </span>
              <span className="bar-track">
                <span className="bar" style={{ width: `${max ? (row.hours / max) * 100 : 0}%` }} />
              </span>
              <span className="bar-value">{format(row.hours)}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  )
}
