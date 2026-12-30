import { useEffect, useState } from 'react'
import { getGoal, listGoalChanges, saveGoal, saveGoalChange } from '../data/goals'
import { isMissingTable } from '../data/places'
import { fmtH, renewal, type GoalChange, type Renewal } from '../lib/goals'
import { serviceYearOf, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { GoalSheet } from './GoalSheet'
import { useToast } from './Toast'

/** 每年 9 月、新的傳道年度開始時，在首頁問一次目標要不要沿用；選了就存起來，不會再問 */
export function YearGoalPrompt({ version, onChanged }: { version: number; onChanged: () => void }) {
  const toast = useToast()
  const today = todayKey()
  const sy = serviceYearOf(today)
  const isSeptember = today.slice(5, 7) === '09'
  const [ask, setAsk] = useState<Renewal | null>(null)
  const [changes, setChanges] = useState<GoalChange[]>([])
  const [ready, setReady] = useState(true)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isSeptember) { setAsk(null); return }
    let alive = true
    const list = listGoalChanges().then(c => ({ c, ok: true })).catch(e => { if (isMissingTable(e)) return { c: [] as GoalChange[], ok: false }; throw e })
    Promise.all([getGoal(sy), getGoal(sy - 1), list])
      .then(([now, prev, { c, ok }]) => { if (!alive) return; setChanges(c); setReady(ok); setAsk(renewal(sy, now, prev, c)) })
      .catch(() => {})
    return () => { alive = false }
  }, [sy, isSeptember, version])

  if (!ask) return null
  async function save(job: () => Promise<void>, done: string) {
    setBusy(true)
    try { await job(); setAsk(null); toast(done); onChanged() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }
  const { kind, hours, include_credit } = ask
  const same = kind === 'month' ? `每月 ${fmtH(hours)} 小時` : `整年 ${fmtH(hours)} 小時`
  const keep = () => save(() => kind === 'month' ? saveGoalChange({ month: `${sy}-09`, hours, include_credit }) : saveGoal(sy, { goal_hours: hours, include_credit }), `今年目標：${same}`)
  const none = () => save(() => saveGoalChange({ month: `${sy}-09`, hours: 0, include_credit }), '今年不設目標，之後想設再到「統計」')

  return (
    <section className="mt-3 rounded-2xl bg-sage-soft p-4" aria-label="新年度目標">
      <b className="block text-sage-deep">新的傳道年度開始了</b>
      <p className="tnum mt-0.5 text-sm leading-relaxed text-muted">
        {kind === 'month' ? `目標目前沿用${same}，整年是 ${fmtH(hours * 12)} 小時。今年也一樣嗎？` : `去年的目標是${same}。今年也一樣嗎？`}
      </p>
      <div className="mt-3 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
        <button onClick={keep} disabled={busy} className="h-11 rounded-xl bg-sage-deep text-sm font-bold text-white disabled:opacity-40">一樣，沿用</button>
        <button onClick={() => setEditing(true)} disabled={busy} className="h-11 rounded-xl border border-sage-deep text-sm font-medium text-sage-deep disabled:opacity-40">調整</button>
        <button onClick={none} disabled={busy} className="h-11 rounded-xl text-sm text-muted disabled:opacity-40">不設</button>
      </div>
      <GoalSheet open={editing} sy={sy} startAt={`${sy}-09`} annual={null} changes={changes} ready={ready} credit={include_credit} onClose={() => setEditing(false)} onSaved={onChanged} />
    </section>
  )
}
