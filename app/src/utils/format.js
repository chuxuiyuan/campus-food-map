function pad(n) {
  return String(n).padStart(2, '0')
}

/** 例如 2026-12-28 00:45 */
export function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 例如 12-28 00:45 */
export function formatShortTime(value) {
  const full = formatDateTime(value)
  return full ? full.slice(5) : ''
}
