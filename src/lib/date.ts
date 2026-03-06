export function isISODateString(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v)
}

export function isoToDayNumber(iso: string): number {
  // Use UTC noon to avoid DST edge cases.
  const [y, m, d] = iso.split('-').map((x) => Number(x))
  const ms = Date.UTC(y, m - 1, d, 12, 0, 0, 0)
  return Math.floor(ms / 86400000)
}

export function dayNumberToISO(dayNumber: number): string {
  const dt = new Date(dayNumber * 86400000)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function clampISO(a: string, b: string): { min: string; max: string } {
  const an = isoToDayNumber(a)
  const bn = isoToDayNumber(b)
  if (an <= bn) return { min: a, max: b }
  return { min: b, max: a }
}

export function todayISO(): string {
  const dt = new Date()
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

