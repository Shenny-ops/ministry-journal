import { fromKey, toKey } from './dates'

/** 上課頻率選項；固定頻率會自動排出之後的預計上課日 */
export const FREQUENCIES = ['每週一次', '每兩週一次', '每月一次', '不固定'] as const

function step(k: string, freq: string | null, n = 1): string | null {
  const d = fromKey(k)
  if (freq === '每週一次') return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n))
  if (freq === '每兩週一次') return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 14 * n))
  if (freq === '每月一次') {
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1)
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
    return toKey(new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last)))
  }
  return null
}
export const isRegular = (freq: string | null) => step('2026-01-01', freq) !== null

/** 依頻率算下一次（例如上完課後自動排下次） */
export function nextAfter(k: string, freq: string | null): string | null {
  return step(k, freq)
}

interface Schedulable { status: string; frequency: string | null; next_session_date: string | null; last_session_date?: string | null; skip_dates?: string[] | null; extra_dates?: string[] | null }

/** 預計上課的起點：有排下次就用下次，沒有就用上次上課＋頻率 */
function baseOf(s: Schedulable): string | null {
  if (s.next_session_date) return s.next_session_date
  if (s.last_session_date) return step(s.last_session_date, s.frequency)
  return null
}

/** 依頻率排出的下一次（不含手動加排的日子） */
function regularNext(s: Schedulable, today: string): string | null {
  const base = baseOf(s)
  if (!base) return null
  const skip = new Set(s.skip_dates ?? [])
  if (!isRegular(s.frequency)) return skip.has(base) ? null : base
  let k = base
  for (let i = 0; i < 400 && (k < today || skip.has(k)); i++) k = step(k, s.frequency)!
  return k
}

/** 手動加排、今天以後、沒請假的日子 */
function extrasFrom(s: Schedulable, today: string): string[] {
  const skip = new Set(s.skip_dates ?? [])
  return (s.extra_dates ?? []).filter(d => d >= today && !skip.has(d)).sort()
}

/** 今天以後第一個預計上課日（請假的日子會跳過，節奏不變；手動加排的日子也算） */
export function nextExpected(s: Schedulable, today: string): string | null {
  if (s.status !== 'active') return s.next_session_date
  const cands = [regularNext(s, today), ...extrasFrom(s, today)].filter(Boolean) as string[]
  return cands.length ? cands.sort()[0] : null
}

/** 接下來的上課（依頻率＋手動加排；包含請假的日子，標示 skipped；extra＝手動加排） */
export function upcoming(s: Schedulable, today: string, count: number): { date: string; skipped: boolean; extra: boolean }[] {
  if (s.status !== 'active') return []
  const skip = new Set(s.skip_dates ?? [])
  const extras = new Set((s.extra_dates ?? []).filter(d => d >= today))
  const out = new Map<string, { date: string; skipped: boolean; extra: boolean }>()
  const base = baseOf(s)
  if (base) {
    if (!isRegular(s.frequency)) { if (base >= today) out.set(base, { date: base, skipped: skip.has(base), extra: false }) }
    else {
      let k = base
      for (let i = 0; i < 400 && k < today; i++) k = step(k, s.frequency)!
      for (let i = 0; i < count; i++) { out.set(k, { date: k, skipped: skip.has(k), extra: false }); k = step(k, s.frequency)! }
    }
  }
  for (const d of extras) out.set(d, { date: d, skipped: skip.has(d), extra: true })
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, count)
}

/** 某段日期內的預計上課日（只算今天以後；手動加排的也算）。includeSkipped=true 時改成回傳請假的日子 */
export function projectedDates(s: Schedulable, from: string, to: string, today: string, includeSkipped = false): string[] {
  if (s.status !== 'active') return []
  const skip = new Set(s.skip_dates ?? [])
  const match = (k: string) => k >= from && k <= to && (includeSkipped ? skip.has(k) : !skip.has(k))
  const out = new Set<string>()
  const base = baseOf(s)
  if (base) {
    if (!isRegular(s.frequency)) { if (match(base)) out.add(base) }
    else {
      let k = base
      for (let i = 0; i < 400 && k < today; i++) k = step(k, s.frequency)!
      for (let i = 0; i < 400 && k <= to; i++) { if (match(k)) out.add(k); k = step(k, s.frequency)! }
    }
  }
  for (const d of s.extra_dates ?? []) if (d >= today && match(d)) out.add(d)
  return [...out].sort()
}
