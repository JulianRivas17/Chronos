/** Monday of the week that contains `date`, at local midnight. */
export function startOfWeek(date: Date): Date {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const daysSinceMonday = (day.getDay() + 6) % 7
  return addDays(day, -daysSinceMonday)
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

/** Monday..Sunday of the week starting at `weekStart`. */
export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

/** YYYY-MM-DD in local time (toISOString would shift to UTC). */
export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDay(date: Date, locale: string): string {
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric'
  })
}

export function formatRange(weekStart: Date, locale: string): string {
  const end = addDays(weekStart, 6)
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }
  return `${weekStart.toLocaleDateString(locale, options)} – ${end.toLocaleDateString(locale, options)}`
}
