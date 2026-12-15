type Cell = string | number

/**
 * One CSV cell (RFC 4180): quoted when it holds a comma, a quote or a line break.
 * Text starting with = + - @ (or a tab or carriage return) gets a leading ' so spreadsheets never run it as a formula.
 */
function toCell(value: Cell): string {
  let text = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function toCsv(rows: Cell[][]): string {
  return rows.map((row) => row.map(toCell).join(',')).join('\r\n')
}
