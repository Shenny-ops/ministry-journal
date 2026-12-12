import { useState } from 'react'
import { Check, Pencil } from './icons'
import { Confirm } from './Sheet'
import { deleteEntry, updateEntry, type Entry } from '../data/entries'
import { catLabel, isCredit } from '../lib/categories'
import { labelDay, todayKey } from '../lib/dates'
import { fmtLong } from '../lib/time'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

/** 首頁提醒：規劃的日子到了，確認有沒有去 */
export function PendingPlans({ plans, onEdit, onChanged }: { plans: Entry[]; onEdit: (e: Entry) => void; onChanged: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [remove, setRemove] = useState<Entry | null>(null)
  const [busy, setBusy] = useState('')
  const today = todayKey()
  if (!plans.length) return null

  async function done(e: Entry) {
    setBusy(e.id)
    try { await updateEntry(e.id, { planned: false }); toast(`已完成 ${fmtLong(e.duration_minutes)}`); onChanged() }
    catch (err) { toast(friendlyError(err), 'error') }
    finally { setBusy('') }
  }
  async function doRemove() {
    if (!remove) return
    try { await deleteEntry(remove.id); toast('已刪除這筆規劃'); setRemove(null); onChanged() }
    catch (err) { toast(friendlyError(err), 'error') }
  }
  async function doneAll() {
    setBusy('all')
    try { for (const e of plans) await updateEntry(e.id, { planned: false }); toast(`已完成 ${plans.length} 筆`); onChanged() }
    catch (err) { toast(friendlyError(err), 'error') }
    finally { setBusy('') }
  }

  return (
    <section className="mt-3 rounded-2xl border border-sage/50 bg-paper p-3">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-1 text-left">
        <span className="min-w-0"><b className="block text-sage-deep">有 {plans.length} 筆規劃待確認</b><span className="block text-xs text-muted">日子到了，有去的話確認一下才會算進時數</span></span>
        <span className="shrink-0 text-sm text-muted">{open ? '收起' : '展開'}</span>
      </button>
      {open && (
        <>
          <ul className="mt-2 divide-y divide-line">
            {plans.map(e => {
              const credit = isCredit(e.category)
              return (
                <li key={e.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="min-w-0 truncate">
                      <span className="tnum">{e.entry_date === today ? '今天' : labelDay(e.entry_date)}</span>
                      <span className={`ml-2 rounded px-1.5 text-xs ${credit ? 'bg-terracotta-soft text-terracotta' : 'bg-sage-soft text-sage-deep'}`}>{catLabel(e.category)}</span>
                      {e.notes && <span className="ml-2 text-sm text-muted">{e.notes}</span>}
                    </span>
                    <b className={`tnum shrink-0 ${credit ? 'text-terracotta' : 'text-sage-deep'}`}>{fmtLong(e.duration_minutes)}</b>
                  </div>
                  <div className="mt-2 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
                    <button onClick={() => done(e)} disabled={!!busy} className={`flex h-10 items-center justify-center gap-1 rounded-lg text-sm font-bold text-white disabled:opacity-50 ${credit ? 'bg-terracotta' : 'bg-sage-deep'}`}><Check size={16} />完成</button>
                    <button onClick={() => onEdit(e)} disabled={!!busy} className="flex h-10 items-center justify-center gap-1 rounded-lg border border-line text-sm"><Pencil size={14} />改時間</button>
                    <button onClick={() => setRemove(e)} disabled={!!busy} className="h-10 rounded-lg border border-line text-sm text-muted">沒去</button>
                  </div>
                </li>
              )
            })}
          </ul>
          {plans.length > 1 && (
            <button onClick={doneAll} disabled={!!busy} className="mt-1 h-10 w-full text-sm text-sage-deep">{busy === 'all' ? '處理中…' : '全部都有去，一次完成'}</button>
          )}
        </>
      )}
      <Confirm open={remove !== null} text={remove ? `${labelDay(remove.entry_date)} 的 ${fmtLong(remove.duration_minutes)} 沒有去，要刪除這筆規劃嗎？` : ''} okLabel="刪除" onOk={doRemove} onCancel={() => setRemove(null)} />
    </section>
  )
}
