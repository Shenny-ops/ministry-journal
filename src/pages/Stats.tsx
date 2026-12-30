import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil } from '../components/icons'
import { useEntries } from '../hooks/useEntries'
import { monthKey, serviceYearMonths, serviceYearOf, serviceYearRange, todayKey } from '../lib/dates'
import { fmtLong, fmtParts } from '../lib/time'
import { getGoal, listGoalChanges, saveGoal, saveGoalChange, type Goal, type GoalChange } from '../data/goals'
import { creditFlag, fmtH, goalSpans, spanLabel, sumGoals, yearGoals } from '../lib/goals'
import { isMissingTable } from '../data/places'
import { GoalSheet } from '../components/GoalSheet'
import { isCredit, isLeave } from '../lib/categories'
import { useToast } from '../components/Toast'
import { ReportSheet } from '../components/ReportSheet'
import { FileText } from '../components/icons'
import { friendlyError } from '../lib/errors'

const h1 = (min: number) => (min / 60).toFixed(1).replace(/\.0$/, '')

export function Stats({ version, bump, userId }: { version: number; bump: () => void; userId: string }) {
  const toast = useToast()
  const thisYear = serviceYearOf(todayKey())
  const [sy, setSy] = useState(thisYear)
  const range = serviceYearRange(sy)
  const { entries, error, loading } = useEntries(range.from, range.to, version)
  const [goalRow, setGoalRow] = useState<Goal | null>(null)
  const [changes, setChanges] = useState<GoalChange[]>([])
  const [goalReady, setGoalReady] = useState(true)
  const [editing, setEditing] = useState(false)
  const [report, setReport] = useState<{ y: number; m0: number } | null>(null)

  useEffect(() => { setGoalRow(null); setEditing(false) }, [sy])
  useEffect(() => {
    let alive = true
    getGoal(sy).then(g => { if (alive) setGoalRow(g) }).catch(() => {})
    listGoalChanges().then(c => { if (alive) { setChanges(c); setGoalReady(true) } }).catch(e => { if (alive && isMissingTable(e)) setGoalReady(false) })
    return () => { alive = false }
  }, [sy, version])

  // 每個月的目標：整年平均，或「從某個月開始每月幾小時」
  const goals = useMemo(() => yearGoals(sy, goalRow, changes), [sy, goalRow, changes])
  const goal = sumGoals(goals)
  const includeCredit = creditFlag(sy, goalRow, changes)
  /** 只有整年一個數字時，沿用原本的說明方式 */
  const uniform = goals.every(g => g.source === 'annual')
  /** 沒有設目標的月份不算進度 */
  const inGoal = (k: string) => (goals.find(g => g.k === k)?.hours ?? 0) > 0

  // 全部從原始紀錄即時計算，不另外存年度總數
  const months = useMemo(() => serviceYearMonths(sy).map(({ y, m0 }) => {
    const k = monthKey(y, m0)
    const list = entries.filter(e => e.entry_date.startsWith(k))
    const done = list.filter(e => !e.planned && e.category === 'ministry')
    return {
      y, m0, k,
      min: done.reduce((s, e) => s + e.duration_minutes, 0),
      credit: list.filter(e => !e.planned && isCredit(e.category)).reduce((s, e) => s + e.duration_minutes, 0),
      leave: list.filter(e => !e.planned && isLeave(e.category)).reduce((s, e) => s + e.duration_minutes, 0),
      plan: list.filter(e => e.planned && e.category === 'ministry').reduce((s, e) => s + e.duration_minutes, 0),
      planC: list.filter(e => e.planned && isCredit(e.category)).reduce((s, e) => s + e.duration_minutes, 0),
      planL: list.filter(e => e.planned && isLeave(e.category)).reduce((s, e) => s + e.duration_minutes, 0),
      days: new Set(done.map(e => e.entry_date)).size,
    }
  }), [entries, sy])
  const total = months.reduce((s, m) => s + m.min, 0)
  const planTotal = months.filter(m => inGoal(m.k)).reduce((s, m) => s + m.plan + (includeCredit ? m.planC : 0), 0)
  const creditTotal = months.reduce((s, m) => s + m.credit, 0)
  const leaveTotal = months.reduce((s, m) => s + m.leave, 0)
  const scoped = months.filter(m => inGoal(m.k))
  const doneMin = scoped.reduce((s, m) => s + m.min, 0)
  const doneCredit = scoped.reduce((s, m) => s + m.credit, 0)
  const counted = doneMin + (includeCredit ? doneCredit : 0)
  const recorded = months.filter(m => m.min > 0)
  const avg = recorded.length ? Math.round(total / recorded.length) : 0
  const max = Math.max(60, ...goals.map(g => uniform ? 0 : g.hours * 60), ...months.map(m => m.min + m.credit + m.leave + m.plan + m.planC + m.planL))
  const nowKey = todayKey().slice(0, 7)
  const tp = fmtParts(total)

  // 目標：剩下的月份＝本月到 8 月（含本月）
  const leftMonths = months.filter(m => m.k >= nowKey && inGoal(m.k)).length
  const goalMin = goal ? goal * 60 : 0
  const minPct = goalMin ? Math.min(100, (doneMin / goalMin) * 100) : 0
  const crPct = goalMin && includeCredit ? Math.min(100 - minPct, (doneCredit / goalMin) * 100) : 0
  const pct = minPct + crPct
  const planPct = goalMin ? Math.min(100 - pct, (planTotal / goalMin) * 100) : 0
  const remain = Math.max(0, goalMin - counted)

  // 每月目標：這個月，以及到上個月為止和目標差多少
  const monthOf = (k: string) => { const m = months.find(x => x.k === k); return m ? m.min + (includeCredit ? m.credit : 0) : 0 }
  const thisGoal = sy === thisYear ? (goals.find(g => g.k === nowKey)?.hours ?? 0) * 60 : 0
  const thisDone = monthOf(nowKey)
  const thisPlan = (() => { const m = months.find(x => x.k === nowKey); return m ? m.plan + (includeCredit ? m.planC : 0) : 0 })()
  const past = goals.filter(g => g.k < nowKey && g.hours > 0)
  const diff = past.reduce((s, g) => s + monthOf(g.k) - g.hours * 60, 0)

  async function toggleCredit() {
    const on = !includeCredit
    const start = `${sy}-09`
    const mine = changes.filter(c => c.month >= start && c.month <= `${sy + 1}-08`)
    const before = { goalRow, changes }
    try {
      if (goalRow) { const row = { ...goalRow, include_credit: on }; setGoalRow(row); await saveGoal(sy, row) }
      // 只改這個年度的設定；沿用以前設定的年度，從 9 月開一筆新的，過去年度才不會跟著變
      const rows = mine.length ? mine.map(c => ({ ...c, include_credit: on })) : goalRow ? [] : [{ month: start, hours: goals[0].hours, include_credit: on }]
      setChanges(cs => [...cs.filter(c => !rows.some(r => r.month === c.month)), ...rows])
      for (const r of rows) await saveGoalChange(r)
    } catch (e) { setGoalRow(before.goalRow); setChanges(before.changes); toast(friendlyError(e), 'error') }
  }

  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-2xl md:px-8 md:pb-12 lg:max-w-5xl">
      <header className="safe-t pt-4">
        <p className="text-[0.7rem] font-medium tracking-wide text-caramel-light">Statistics</p>
        <div className="flex items-center justify-between">
          <button onClick={() => setSy(sy - 1)} aria-label="上一個傳道年度" className="grid h-11 w-11 place-items-center text-caramel"><ChevronLeft size={22} /></button>
          <div className="text-center">
            <h1 className="tnum text-xl font-bold text-caramel">{sy}–{sy + 1} 傳道年度</h1>
            <p className="tnum text-xs text-muted">{sy}/09/01 – {sy + 1}/08/31{sy === thisYear ? '・目前年度' : ''}</p>
          </div>
          <button onClick={() => setSy(sy + 1)} disabled={sy >= thisYear} aria-label="下一個傳道年度" className="grid h-11 w-11 place-items-center text-caramel disabled:opacity-25"><ChevronRight size={22} /></button>
        </div>
      </header>

      {error && <p className="mt-3 rounded-xl bg-card p-3 text-sm text-danger">{error}</p>}

      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div>
      <section className="mt-6 text-center lg:rounded-2xl lg:bg-card lg:py-6">
        <p className="text-sm text-muted">年度傳道累計</p>
        <p className="tnum mt-1 text-5xl font-bold text-sage-deep">{tp.h}<span className="mx-1 text-xl font-medium">小時</span>{tp.m > 0 && <>{tp.m}<span className="ml-1 text-xl font-medium">分</span></>}</p>
        <p className="tnum mt-2 text-sm text-muted">{recorded.length} 個月有紀錄{recorded.length > 0 && `・平均每月 ${fmtLong(avg)}`}</p>
      </section>

      {(creditTotal > 0 || leaveTotal > 0) && (
        <section className="mt-6 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-line p-4">
            <p className="text-sm text-muted">其他服務（折抵）</p>
            <p className="tnum mt-1 text-2xl font-bold text-terracotta">{h1(creditTotal)}<span className="ml-1 text-sm font-medium">小時</span></p>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="text-sm text-muted">休假</p>
            <p className="tnum mt-1 text-2xl font-bold text-stone">{h1(leaveTotal)}<span className="ml-1 text-sm font-medium">小時</span></p>
          </div>
          <p className="col-span-2 text-xs text-muted">都分開統計，不包含在上面的傳道時數裡。</p>
        </section>
      )}

      {/* 年度目標 */}
      <section className="mt-6 rounded-2xl bg-card p-4" data-tour="goal">
        <div className="flex items-center justify-between">
          <p className="font-bold">年度目標</p>
          <button onClick={() => setEditing(true)} className="flex h-9 items-center gap-1 px-2 text-sm text-sage-deep">
            <Pencil size={14} />{goal ? '調整' : '設定目標'}
          </button>
        </div>
        {goal ? (
          <>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tnum"><b className="text-2xl text-sage-deep">{h1(counted)}</b><span className="text-muted"> / {fmtH(goal)} 小時</span></span>
              <span className="tnum text-sm text-muted">{Math.floor(pct)}%</span>
            </div>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-paper">
              <div className="h-full bg-sage-deep" style={{ width: `${minPct}%` }} />
              <div className="h-full bg-terracotta" style={{ width: `${crPct}%` }} />
              <div className="h-full bg-sage/40" style={{ width: `${planPct}%` }} />
            </div>
            {!uniform && (
              <>
                <p className="tnum mt-2 text-xs text-muted">{goalSpans(goals).filter(g => g.source !== 'none').map(g => g.hours ? `${spanLabel(g)}每月 ${fmtH(g.hours)}` : `${spanLabel(g)}不設目標`).join('・')}</p>
                {thisGoal > 0 && (
                  <div className="mt-3 border-t border-line pt-3" data-testid="this-month">
                    <div className="tnum flex items-baseline justify-between text-sm"><span className="font-bold">這個月</span><span><b className="text-lg text-sage-deep">{h1(thisDone)}</b><span className="text-muted"> / {h1(thisGoal)} 小時</span></span></div>
                    <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-paper">
                      <div className="h-full bg-sage-deep" style={{ width: `${Math.min(100, (thisDone / thisGoal) * 100)}%` }} />
                      <div className="h-full bg-sage/40" style={{ width: `${Math.min(100 - Math.min(100, (thisDone / thisGoal) * 100), (thisPlan / thisGoal) * 100)}%` }} />
                    </div>
                    <p className="tnum mt-1.5 text-sm leading-relaxed text-muted">{thisDone >= thisGoal ? '這個月的目標已經達成了。' : <>還差 {h1(thisGoal - thisDone)} 小時{thisPlan > 0 && `，已規劃 ${h1(thisPlan)} 小時，預計會到 ${h1(thisDone + thisPlan)} 小時`}。</>}</p>
                  </div>
                )}
                <p className="tnum mt-3 border-t border-line pt-3 text-sm leading-relaxed text-muted">
                  {past.length > 0 && <>到 {Number(past[past.length - 1].k.slice(5))} 月底，{Math.abs(diff) < 6 ? '剛好跟上目標' : `比目標${diff > 0 ? '多' : '少'} ${h1(Math.abs(diff))} 小時`}{diff <= -6 && leftMonths > 0 && `；平均分到接下來 ${leftMonths} 個月，每個月多約 ${h1(-diff / leftMonths)} 小時`}。</>}
                  {remain === 0 ? '已經達成今年的目標了。' : past.length === 0 ? `整年還差 ${h1(remain)} 小時。` : ''}
                </p>
              </>
            )}
            {uniform && <p className="tnum mt-2 text-sm leading-relaxed text-muted">
              {remain === 0 ? '已經達成今年的目標了。'
                : sy === thisYear && leftMonths > 0 ? <>還差 {h1(remain)} 小時，接下來 {leftMonths} 個月（含本月）平均每月約 {Math.ceil(remain / 60 / leftMonths)} 小時。</>
                : <>還差 {h1(remain)} 小時。</>}
              {planTotal > 0 && remain > 0 && <><br />加上已規劃的 {h1(planTotal)} 小時，預計會到 {h1(counted + planTotal)} 小時。</>}
            </p>}
            <label className="mt-3 flex items-center gap-2.5 border-t border-line pt-3 text-sm">
              <input type="checkbox" checked={includeCredit} onChange={toggleCredit} className="h-5 w-5 accent-[#6F7761]" />
              <span>目標進度也算入折抵時數{includeCredit && doneCredit > 0 && <span className="tnum block text-xs text-muted">傳道 {h1(doneMin)}＋折抵 {h1(doneCredit)} 小時</span>}</span>
            </label>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">想要的話可以填整年或每月的目標，這裡會幫你算進度。中途改變也可以。</p>
        )}
      </section>

      </div>
      <section className="mt-6">
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_5.5rem] items-center gap-x-2 gap-y-2.5 text-sm">
          {months.map(m => (
            <div key={m.k} className="contents">
              <button onClick={() => m.k <= nowKey && setReport({ y: m.y, m0: m.m0 })} disabled={m.k > nowKey}
                className={`tnum h-8 text-left ${m.k === nowKey ? 'font-bold text-sage-deep' : 'text-muted'} ${m.k <= nowKey ? 'underline decoration-line decoration-dotted underline-offset-4' : ''}`}>{m.m0 + 1} 月</button>
              <div className="relative flex h-6 overflow-hidden rounded-md bg-card">
                {!uniform && inGoal(m.k) && <i aria-label={`目標 ${fmtH(goals.find(g => g.k === m.k)!.hours)} 小時`} className="absolute inset-y-0 z-10 w-0.5 bg-caramel" style={{ left: `calc(${((goals.find(g => g.k === m.k)!.hours * 60) / max) * 100}% - 2px)` }} />}
                <div className={`h-full ${m.k === nowKey ? 'bg-sage-deep' : 'bg-sage'}`} style={{ width: `${(m.min / max) * 100}%` }} />
                <div className="h-full bg-terracotta/80" style={{ width: `${(m.credit / max) * 100}%` }} />
                <div className="h-full bg-sage/30" style={{ width: `${(m.plan / max) * 100}%` }} />
                <div className="h-full bg-terracotta/25" style={{ width: `${(m.planC / max) * 100}%` }} />
                <div className="h-full bg-stone/60" style={{ width: `${(m.leave / max) * 100}%` }} />
                <div className="h-full bg-stone/20" style={{ width: `${(m.planL / max) * 100}%` }} />
              </div>
              <span className="tnum text-right">
                {m.min || m.credit ? <><b className="font-semibold">{h1(m.min)}h</b>{m.credit ? <span className="ml-1 text-xs text-terracotta">+{h1(m.credit)}</span> : <span className="ml-1.5 text-xs text-muted">{m.days}天</span>}</>
                  : m.plan || m.planC ? <span className="text-xs text-muted">規劃 {h1(m.plan + m.planC)}h</span>
                  : <span className="text-muted/60">{m.k > nowKey ? '' : '–'}</span>}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-muted">
          {!uniform && goal > 0 && <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-0.5 bg-caramel" />目標</span>}
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-sage" />傳道</span>
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-terracotta/80" />折抵</span>
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-stone/60" />休假</span>
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-sage/30" /><i className="-ml-1 inline-block h-2.5 w-2.5 rounded-sm bg-terracotta/25" />規劃</span>
        </p>
        {loading && <p className="mt-3 text-center text-sm text-muted">讀取中…</p>}
        <button onClick={() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); setReport({ y: d.getFullYear(), m0: d.getMonth() }) }}
          data-tour="report" className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-medium text-sage-deep">
          <FileText size={18} /> 產生月報告
        </button>
        <p className="mt-1.5 text-center text-xs text-muted">點上面的月份，也可以看那個月的報告</p>
      </section>

      </div>
      <GoalSheet open={editing} sy={sy} annual={goalRow} changes={changes} ready={goalReady} credit={includeCredit} onClose={() => setEditing(false)} onSaved={bump} />
      <ReportSheet open={report !== null} initial={report ?? { y: 2000, m0: 0 }} userId={userId} onClose={() => setReport(null)} onChanged={bump} />

      <p className="mt-8 rounded-xl bg-card p-3 text-xs leading-relaxed text-muted">
        年度傳道累計和平均只算已完成的傳道時數，折抵、休假和規劃都不算。平均每月＝年度累計時數 ÷ 有紀錄的月份數（沒有紀錄的月份不列入）。每年 9 月 1 日自動進入新年度，過去年度的紀錄和目標都會保留。
      </p>
    </div>
  )
}
