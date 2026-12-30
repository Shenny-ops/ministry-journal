import { monthKey, serviceYearMonths } from './dates'

/** 從某個月開始的每月目標；之後一直沿用，直到下一次改變。month 是 YYYY-MM，hours 0 代表不設目標 */
export interface GoalChange { month: string; hours: number; include_credit: boolean }
/** 整年一個數字的目標 */
export interface Goal { goal_hours: number; include_credit: boolean }

export type GoalSource = 'annual' | 'month' | 'carry' | 'none'
export interface MonthGoal { k: string; hours: number; source: GoalSource; from: string }

export const fmtH = (n: number) => String(Math.round(n * 10) / 10)
const mLabel = (k: string) => `${Number(k.slice(5))} 月`
export const ymLabel = (k: string) => `${k.slice(0, 4)} 年 ${mLabel(k)}`

/**
 * 這個傳道年度每個月的目標：
 * 1. 年度內有設「從某月開始」→ 用最近的一次
 * 2. 有整年目標 → 平均到每個月
 * 3. 都沒有 → 沿用以前最後一次設定的每月目標
 */
export function yearGoals(sy: number, annual: Goal | null, changes: GoalChange[]): MonthGoal[] {
  const sorted = [...changes].sort((a, b) => a.month.localeCompare(b.month))
  const start = `${sy}-09`
  return serviceYearMonths(sy).map(({ y, m0 }) => {
    const k = monthKey(y, m0)
    const last = sorted.filter(c => c.month <= k).pop()
    if (last && last.month >= start) return { k, hours: last.hours, source: 'month', from: last.month }
    if (annual) return { k, hours: annual.goal_hours / 12, source: 'annual', from: start }
    if (last) return { k, hours: last.hours, source: 'carry', from: last.month }
    return { k, hours: 0, source: 'none', from: start }
  })
}
export const sumGoals = (g: MonthGoal[]) => Math.round(g.reduce((s, m) => s + m.hours, 0) * 10) / 10

/** 把連續、同一次設定的月份合在一起 */
export function goalSpans(g: MonthGoal[]): (MonthGoal & { to: string; count: number })[] {
  const out: (MonthGoal & { to: string; count: number })[] = []
  for (const m of g) {
    const p = out[out.length - 1]
    if (p && p.source === m.source && p.from === m.from) { p.to = m.k; p.count++ } else out.push({ ...m, to: m.k, count: 1 })
  }
  return out
}
export const spanLabel = (s: { k: string; to: string }) => s.k === s.to ? mLabel(s.k) : `${mLabel(s.k).replace(' 月', '')}–${mLabel(s.to)}`

/** 這個年度的進度要不要算入折抵 */
export function creditFlag(sy: number, annual: Goal | null, changes: GoalChange[]): boolean {
  if (annual) return annual.include_credit
  const end = `${sy + 1}-08`
  const last = [...changes].filter(c => c.month <= end).sort((a, b) => a.month.localeCompare(b.month)).pop()
  return last?.include_credit ?? false
}

/** 新年度要不要問「今年也一樣嗎」：今年還沒設過、去年有目標才問 */
export type Renewal = { kind: 'month' | 'year'; hours: number; include_credit: boolean }
export function renewal(sy: number, annualNow: Goal | null, annualPrev: Goal | null, changes: GoalChange[]): Renewal | null {
  const start = `${sy}-09`
  if (annualNow || changes.some(c => c.month >= start && c.month <= `${sy + 1}-08`)) return null
  const last = changes.filter(c => c.month < start).sort((a, b) => a.month.localeCompare(b.month)).pop()
  if (last) return last.hours > 0 ? { kind: 'month', hours: last.hours, include_credit: last.include_credit } : null
  return annualPrev ? { kind: 'year', hours: annualPrev.goal_hours, include_credit: annualPrev.include_credit } : null
}
