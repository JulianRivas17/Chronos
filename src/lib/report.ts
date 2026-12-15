// Pure functions that turn logged entries into dashboard numbers. No React, no Supabase.
import type { ReportEntry } from '../domain/types'
import { addDays, startOfWeek, toISODate } from './week'

export type Period = '4w' | '12w' | 'year'

export interface Total {
  key: string
  label: string
  hours: number
}

/** From the Monday that starts the period to the Sunday that ends the current week. */
export function periodRange(period: Period, today: Date): { from: Date; to: Date } {
  const thisWeek = startOfWeek(today)
  const to = addDays(thisWeek, 6)
  if (period === '4w') return { from: addDays(thisWeek, -7 * 3), to }
  if (period === '12w') return { from: addDays(thisWeek, -7 * 11), to }
  return { from: startOfWeek(new Date(today.getFullYear(), 0, 1)), to }
}

/** Every week of the range, empty ones included, so the chart shows gaps as zero. */
export function hoursByWeek(entries: ReportEntry[], from: Date, to: Date): Total[] {
  const weeks = new Map<string, number>()
  for (let week = from; week <= to; week = addDays(week, 7)) weeks.set(toISODate(week), 0)
  for (const entry of entries) {
    const week = toISODate(startOfWeek(new Date(`${entry.date}T00:00:00`)))
    if (weeks.has(week)) weeks.set(week, (weeks.get(week) ?? 0) + entry.hours)
  }
  return [...weeks].map(([week, hours]) => ({ key: week, label: week, hours }))
}

/** Hours summed by a key, largest first. */
export function hoursBy(
  entries: ReportEntry[],
  key: (entry: ReportEntry) => string,
  label: (entry: ReportEntry) => string
): Total[] {
  const totals = new Map<string, Total>()
  for (const entry of entries) {
    const id = key(entry)
    const total = totals.get(id) ?? { key: id, label: label(entry), hours: 0 }
    total.hours += entry.hours
    totals.set(id, total)
  }
  return [...totals.values()].sort((a, b) => b.hours - a.hours)
}

/** Keeps the largest `limit` rows and folds the rest into one "Other" row. */
export function topWithOther(rows: Total[], limit: number, otherLabel: string): Total[] {
  if (rows.length <= limit) return rows
  const rest = rows.slice(limit - 1)
  return [
    ...rows.slice(0, limit - 1),
    { key: 'other', label: otherLabel, hours: rest.reduce((sum, row) => sum + row.hours, 0) }
  ]
}

export function countDistinct(entries: ReportEntry[], key: (entry: ReportEntry) => string) {
  return new Set(entries.map(key)).size
}

/** A round axis maximum (1, 2, 2.5 or 5 times a power of ten) at or above the value. */
export function niceMax(value: number): number {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= value) ?? 10
  return step * power
}
