/** 日期字串一律 YYYY-MM-DD，依手機的當地時間計算（不用 toISOString，避免時差跑掉一天） */
const pad = (n: number) => String(n).padStart(2, '0')
export const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export function fromKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function todayKey(): string {
  return toKey(new Date())
}
export function monthKey(y: number, m0: number): string {
  return `${y}-${pad(m0 + 1)}`
}
/** 月曆 6 週格子（週日開頭） */
export function calendarGrid(y: number, m0: number): Date[] {
  const first = new Date(y, m0, 1)
  const start = new Date(y, m0, 1 - first.getDay())
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
}
export function labelDay(k: string): string {
  const d = fromKey(k)
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`
}
export function labelDayLong(k: string): string {
  const d = fromKey(k)
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（星期${WEEK[d.getDay()]}）`
}

/** 傳道年度：9/1 – 隔年 8/31，以開始的年份代表 */
export function serviceYearOf(k: string): number {
  const d = fromKey(k)
  return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1
}
export function serviceYearRange(start: number): { from: string; to: string } {
  return { from: `${start}-09-01`, to: `${start + 1}-08-31` }
}
export function serviceYearMonths(start: number): { y: number; m0: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(start, 8 + i, 1)
    return { y: d.getFullYear(), m0: d.getMonth() }
  })
}

export function addDays(k: string, n: number): string {
  const d = fromKey(k)
  return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}
