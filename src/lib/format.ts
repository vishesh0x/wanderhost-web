/**
 * Formatting helpers. Brand rules: Indian digit grouping (₹1,84,300),
 * exact numbers, dates like "12 Jan 2027", times in 24 h ("14:00").
 */

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** ₹53,123. Negative values get a real minus sign: −₹4,480. */
export function inr(amount: number): string {
  const n = Math.round(amount)
  const s = '₹' + inrFmt.format(Math.abs(n))
  return n < 0 ? '−' + s : s
}

export function num(n: number): string {
  return inrFmt.format(n)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Parse 'YYYY-MM-DD' as a local calendar day (no time zone shift). */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function today(): string {
  return toDay(new Date())
}

export function addDays(iso: string, n: number): string {
  const d = parseDay(iso)
  d.setDate(d.getDate() + n)
  return toDay(d)
}

export function nightsBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000)
}

/** Every night of a stay: check-in up to the day before check-out. */
export function nightsOf(checkIn: string, checkOut: string): string[] {
  const out: string[] = []
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d)
  return out
}

/** 12 Jan 2027 */
export function date(iso: string, opts: { year?: boolean } = {}): string {
  const d = parseDay(iso)
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`
  return opts.year === false ? base : `${base} ${d.getFullYear()}`
}

/** 12 January */
export function dateLong(iso: string): string {
  const d = parseDay(iso)
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`
}

/** Tue 12 Jan 2027 */
export function dateWithDay(iso: string): string {
  const d = parseDay(iso)
  return `${DAYS_SHORT[d.getDay()]} ${date(iso)}`
}

export function weekday(iso: string): string {
  return DAYS[parseDay(iso).getDay()]
}

export function monthName(month: number): string {
  return MONTHS_LONG[month]
}

/** "12 to 19 Jan 2027", "28 Dec 2026 to 3 Jan 2027" */
export function dateRange(a: string, b: string, opts: { year?: boolean } = {}): string {
  const da = parseDay(a)
  const db = parseDay(b)
  const showYear = opts.year !== false
  if (da.getFullYear() !== db.getFullYear()) return `${date(a)} to ${date(b)}`
  if (da.getMonth() === db.getMonth())
    return `${da.getDate()} to ${db.getDate()} ${MONTHS[db.getMonth()]}${showYear ? ' ' + db.getFullYear() : ''}`
  return `${date(a, { year: false })} to ${date(b, { year: false })}${showYear ? ' ' + db.getFullYear() : ''}`
}

/** 14:00 */
export function time(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 7 Jan 2027, 14:00 */
export function dateTime(iso: string): string {
  return `${date(toDay(new Date(iso)))}, ${time(iso)}`
}

/** "7 hours", "3 days", "26 hours" */
export function ago(iso: string, now = Date.now()): string {
  return duration(now - new Date(iso).getTime())
}

export function until(iso: string, now = Date.now()): string {
  return duration(new Date(iso).getTime() - now)
}

export function duration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return plural(m, 'minute')
  const h = Math.round(m / 60)
  if (h < 48) return plural(h, 'hour')
  return plural(Math.round(h / 24), 'day')
}

export function plural(n: number, word: string, many?: string): string {
  return `${num(n)} ${n === 1 ? word : (many ?? word + 's')}`
}

export function greeting(now = new Date()): string {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

/** Sunday 6 December */
export function todayLong(now = new Date()): string {
  return `${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS_LONG[now.getMonth()]}`
}

export function guestsLabel(g: { adults: number; children?: number; infants?: number; pets?: number }): string {
  const parts = [plural(g.adults, 'adult')]
  if (g.children) parts.push(plural(g.children, 'child', 'children'))
  if (g.infants) parts.push(plural(g.infants, 'infant'))
  if (g.pets) parts.push(plural(g.pets, 'pet'))
  return parts.join(', ')
}

export function initials(first: string, last?: string): string {
  return (first[0] ?? '').toUpperCase() + (last?.[0] ?? '').toUpperCase()
}

/** "Assagao, North Goa" */
export function place(s: { area: string; region: string }): string {
  return s.area === s.region ? s.area : `${s.area}, ${s.region}`
}

export function bedsLine(s: { bedrooms: number; beds: number; baths: number }): string {
  const rooms = s.bedrooms === 0 ? 'Studio' : plural(s.bedrooms, 'bedroom')
  return `${rooms}, ${plural(s.beds, 'bed')}, ${plural(s.baths, 'bath')}`
}
