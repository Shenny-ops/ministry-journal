import { useEffect, useState } from 'react'
import { Pencil, Trash2 } from './icons'
import { Confirm, Sheet } from './Sheet'
import { Field, inputCls } from './Field'
import { useToast } from './Toast'
import { deleteGoalChange, saveGoal, saveGoalChange } from '../data/goals'
import { fmtH, goalSpans, spanLabel, sumGoals, yearGoals, ymLabel, type Goal, type GoalChange } from '../lib/goals'
import { monthKey, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'

/** 從年度開始的 9 月起，往後列 count 個月 */
const monthsFrom = (sy: number, count: number) => Array.from({ length: count }, (_, i) => { const d = new Date(sy, 8 + i, 1); return monthKey(d.getFullYear(), d.getMonth()) })

/** 調整目標：從某個月開始每月幾小時，或整年一個數字 */
export function GoalSheet({ open, sy, startAt, annual, changes, ready, credit, onClose, onSaved }: {
  open: boolean; sy: number
  /** 預設從哪個月開始；沒給就是下個月 */
  startAt?: string
  annual: Goal | null; changes: GoalChange[]
  /** 013 SQL 執行過了沒 */
  ready: boolean
  credit: boolean; onClose: () => void; onSaved: () => void
}) {
  const toast = useToast()
  const [tab, setTab] = useState<'month' | 'year'>('month')
  const [month, setMonth] = useState('')
  const [hours, setHours] = useState('')
  const [year, setYear] = useState('')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<GoalChange | null>(null)

  const start = `${sy}-09`, end = `${sy + 1}-08`
  const inYear = changes.filter(c => c.month >= start && c.month <= end)
  const later = changes.filter(c => c.month > end).sort((a, b) => a.month.localeCompare(b.month))
  const options = monthsFrom(sy, 24)

  useEffect(() => {
    if (!open) return
    const t = todayKey()
    const next = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)), 1)
    const k = monthKey(next.getFullYear(), next.getMonth())
    setMonth(startAt ?? (options.includes(k) ? k : start))
    setHours(''); setYear(annual ? String(annual.goal_hours) : ''); setBusy(false); setRemoving(null)
    setTab(ready ? 'month' : 'year')
  }, [open, sy])

  const now = yearGoals(sy, annual, changes)
  const spans = goalSpans(now).filter(s => s.source !== 'none')
  const h = hours.trim() === '' ? null : Number(hours)
  const valid = h !== null && Number.isFinite(h) && h >= 0 && h <= 744
  const after = valid ? yearGoals(sy, annual, [...changes.filter(c => c.month !== month), { month, hours: h!, include_credit: credit }]) : null
  const following = [...changes].filter(c => c.month > month).sort((a, b) => a.month.localeCompare(b.month))[0]

  async function run(job: () => Promise<void>, done: string, close = true) {
    setBusy(true)
    try { await job(); toast(done); onSaved(); if (close) onClose() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }
  const saveMonth = () => valid && run(() => saveGoalChange({ month, hours: Math.round(h! * 10) / 10, include_credit: credit }), h === 0 ? `${ymLabel(month)}起不設目標` : `${ymLabel(month)}起，每月 ${fmtH(h!)} 小時`)
  function saveYear() {
    const n = year.trim() === '' ? null : Math.round(Number(year))
    if (n !== null && (!Number.isFinite(n) || n <= 0 || n > 2000)) { toast('請輸入 1–2000 之間的時數', 'error'); return }
    void run(() => saveGoal(sy, n ? { goal_hours: n, include_credit: credit } : null), n ? `目標設為 ${n} 小時` : '已清除整年目標')
  }
  const edit = (k: string, v: number) => { setTab('month'); setMonth(k); setHours(fmtH(v)) }

  return (
    <Sheet open={open} onClose={onClose} title="調整目標">
      {(spans.length > 0 || later.length > 0) && (
        <section className="rounded-2xl bg-card px-4 py-2" aria-label="目前的目標">
          <ul className="divide-y divide-line">
            {spans.map(s => (
              <li key={s.k} className="flex items-center gap-2 py-2">
                <span className="tnum w-20 shrink-0 text-sm text-muted">{spanLabel(s)}</span>
                <span className="tnum min-w-0 flex-1"><b>{s.hours ? `每月 ${s.source === 'annual' && s.hours % 1 ? '約 ' : ''}${fmtH(s.hours)} 小時` : '不設目標'}</b>
                  {s.source === 'annual' && <span className="block text-xs text-muted">整年 {annual?.goal_hours} 小時平均</span>}
                  {s.source === 'carry' && <span className="block text-xs text-muted">沿用 {ymLabel(s.from)}的設定</span>}
                </span>
                {/* 整年平均、沿用以前設定的月份：從這一段的第一個月改成每月目標 */}
                {ready && (s.source === 'annual' || s.source === 'carry') && (
                  <button onClick={() => edit(s.k, s.hours)} aria-label={`修改 ${spanLabel(s)}的目標`} className="mr-10 grid h-10 w-10 shrink-0 place-items-center text-caramel"><Pencil size={16} /></button>
                )}
                {s.source === 'month' && (
                  <span className="flex shrink-0">
                    <button onClick={() => edit(s.from, s.hours)} aria-label={`修改 ${ymLabel(s.from)}的目標`} className="grid h-10 w-10 place-items-center text-caramel"><Pencil size={16} /></button>
                    <button onClick={() => setRemoving(changes.find(c => c.month === s.from) ?? null)} aria-label={`刪除 ${ymLabel(s.from)}的目標`} className="grid h-10 w-10 place-items-center text-muted"><Trash2 size={16} /></button>
                  </span>
                )}
              </li>
            ))}
            {later.map(c => (
              <li key={c.month} className="flex items-center gap-2 py-2">
                <span className="tnum w-20 shrink-0 text-sm text-muted">{c.month.replace('-', '/')} 起</span>
                <b className="tnum flex-1">{c.hours ? `每月 ${fmtH(c.hours)} 小時` : '不設目標'}</b>
                <span className="flex shrink-0">
                  <button onClick={() => edit(c.month, c.hours)} aria-label={`修改 ${ymLabel(c.month)}的目標`} className="grid h-10 w-10 place-items-center text-caramel"><Pencil size={16} /></button>
                  <button onClick={() => setRemoving(c)} aria-label={`刪除 ${ymLabel(c.month)}的目標`} className="grid h-10 w-10 place-items-center text-muted"><Trash2 size={16} /></button>
                </span>
              </li>
            ))}
          </ul>
          {spans.length > 0 && <p className="tnum border-t border-line py-2 text-sm text-muted">{sy}–{sy + 1} 年度共 <b className="text-ink">{fmtH(sumGoals(now))}</b> 小時</p>}
        </section>
      )}

      {inYear.length === 0 && (
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-card p-1" role="radiogroup" aria-label="目標方式">
          {([['month', '每月目標'], ['year', '整年一個數字']] as const).map(([id, label]) => (
            <button key={id} role="radio" aria-checked={tab === id} onClick={() => setTab(id)} className={`h-10 rounded-lg text-sm font-medium ${tab === id ? 'bg-sage-deep text-white' : 'text-muted'}`}>{label}</button>
          ))}
        </div>
      )}

      {tab === 'year' && inYear.length === 0 ? (
        <form onSubmit={e => { e.preventDefault(); saveYear() }} className="mt-4">
          <Field label={`${sy}–${sy + 1} 整年目標（小時）`} hint="清空再儲存，就會取消整年目標">
            <input inputMode="numeric" value={year} onChange={e => setYear(e.target.value.replace(/[^\d]/g, ''))} placeholder="例如 600" className={`tnum ${inputCls}`} />
          </Field>
          <button disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">儲存</button>
        </form>
      ) : !ready ? (
        <p className="mt-4 rounded-xl bg-card p-3 text-sm leading-relaxed text-muted">每月目標要先在 Supabase 執行最新的 SQL（013）才能使用。</p>
      ) : (
        <form onSubmit={e => { e.preventDefault(); void saveMonth() }} className="mt-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="從哪個月開始">
              <select value={month} onChange={e => setMonth(e.target.value)} className={`tnum ${inputCls}`}>
                {(month && !options.includes(month) ? [...options, month] : options).map(k => <option key={k} value={k}>{ymLabel(k)}</option>)}
              </select>
            </Field>
            <Field label="每月幾小時">
              <input inputMode="decimal" value={hours} onChange={e => setHours(e.target.value.replace(/[^\d.]/g, ''))} placeholder="例如 100" className={`tnum ${inputCls}`} />
            </Field>
          </div>
          <div className="tnum mt-3 rounded-xl bg-sage-soft p-3 text-sm leading-relaxed text-sage-deep" aria-label="改了之後">
            {after ? (
              <>
                {month <= end && month >= start && <p>這個年度會{sumGoals(now) ? `從 ${fmtH(sumGoals(now))} 變成` : '是'} <b>{fmtH(sumGoals(after))} 小時</b>：{goalSpans(after).filter(s => s.source !== 'none').map(s => `${spanLabel(s)}每月 ${fmtH(s.hours)}`).join('、')}。</p>}
                <p>{changes.some(c => c.month === month) ? `會取代 ${ymLabel(month)}原本的設定。` : `${ymLabel(month)}以前不會變。`}{h === 0 ? '之後不設目標，' : `之後每個月都是 ${fmtH(h!)} 小時，`}{following ? `到 ${ymLabel(following.month)}的下一次設定為止。` : '直到你再改。'}</p>
              </>
            ) : <p>改變之前的月份不會動到，之後會一直沿用，直到你再改。填 0 代表從那個月起不設目標。</p>}
          </div>
          <button disabled={busy || !valid} className="mt-4 h-12 w-full rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">儲存</button>
        </form>
      )}
      <Confirm open={removing !== null} text={removing ? `要刪除「${ymLabel(removing.month)}起，${removing.hours ? `每月 ${fmtH(removing.hours)} 小時` : '不設目標'}」嗎？\n那之後會改回前一次的設定，時數紀錄不受影響。` : ''} okLabel="刪除"
        onOk={() => { const c = removing; setRemoving(null); if (c) void run(() => deleteGoalChange(c.month), '已刪除', false) }} onCancel={() => setRemoving(null)} />
    </Sheet>
  )
}
