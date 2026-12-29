import { useState } from 'react'
import { Sheet } from './Sheet'
import { BookOpen, MapPin, Check } from './icons'
import { setExtra, type Student } from '../data/students'
import { updateContact, type Contact } from '../data/contacts'
import { projectedDates, isRegular } from '../lib/schedule'
import { RescheduleSheet } from './RescheduleSheet'
import { fromKey, toKey } from '../lib/dates'
import { labelDay, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

/** 名字下面的地址；沒填地址就顯示地區，都沒有就不顯示 */
function Address({ address, area }: { address?: string | null; area?: string | null }) {
  const text = address || area
  return text ? <span className="block text-sm leading-snug break-words text-ink/75">{text}</span> : null
}

/** 在月曆某一天排聖經課程或續訪 */
export function ScheduleSheet({ open, date, students, contacts, onClose, onSaved }: {
  open: boolean; date: string; students: Student[]; contacts: Contact[]; onClose: () => void; onSaved: () => void
}) {
  const toast = useToast()
  const today = todayKey()
  const [tab, setTab] = useState<'students' | 'contacts'>('students')
  const [busy, setBusy] = useState('')
  const [ask, setAsk] = useState<{ s: Student; near: string } | null>(null)
  const [move, setMove] = useState<{ s: Student; from: string } | null>(null)
  // 只列進行中的：課程暫停／已結束的學生，續訪資料可能還是「持續中」，所以有學生資料的人一律不放進續訪這一欄
  const active = students.filter(s => s.status === 'active')
  const studentContactIds = new Set(students.map(s => s.contact_id))
  const visits = contacts.filter(c => c.status === 'active' && !studentContactIds.has(c.id))

  /** 固定頻率的學生：找這天前後一週內原本排的課，問是多加一次還是改期 */
  function nearRegular(s: Student): string | null {
    const d = fromKey(date)
    const from = toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6))
    const to = toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6))
    const list = projectedDates({ ...s, extra_dates: [] }, from, to, today).filter(k => k !== date)
    if (!list.length) return null
    return list.sort((a, b) => Math.abs(fromKey(a).getTime() - d.getTime()) - Math.abs(fromKey(b).getTime() - d.getTime()))[0]
  }
  function tapStudent(s: Student) {
    const near = isRegular(s.frequency) ? nearRegular(s) : null
    if (near) setAsk({ s, near }); else pickStudent(s)
  }

  async function pickStudent(s: Student) {
    setAsk(null)
    setBusy(s.id)
    try { await setExtra(s, date, true); toast(`已排 ${s.contact?.name} ${labelDay(date)} 上課`); onSaved() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy('') }
  }
  async function pickContact(c: Contact) {
    setBusy(c.id)
    try { await updateContact(c.id, { next_visit_date: date }); toast(`已排 ${c.name} ${labelDay(date)} 續訪`); onSaved() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy('') }
  }

  return (
    <>
    <Sheet open={open} onClose={onClose} title={`${labelDay(date)} 要排誰？`}>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1 text-sm">
        <button onClick={() => setTab('students')} className={`flex h-10 items-center justify-center gap-1.5 rounded-lg font-medium ${tab === 'students' ? 'bg-terracotta text-white' : 'text-muted'}`}><BookOpen size={16} />聖經課程</button>
        <button onClick={() => setTab('contacts')} className={`flex h-10 items-center justify-center gap-1.5 rounded-lg font-medium ${tab === 'contacts' ? 'bg-mustard text-white' : 'text-muted'}`}><MapPin size={16} />續訪</button>
      </div>
      <ul className="mt-3 max-h-[50dvh] divide-y divide-line overflow-y-auto">
        {tab === 'students' && active.map(s => {
          const already = projectedDates(s, date, date, today).length > 0
          return (
            <li key={s.id}>
              <button disabled={already || !!busy} onClick={() => tapStudent(s)} className="flex w-full items-center justify-between gap-3 py-3 text-left disabled:opacity-60">
                <span className="min-w-0"><b className="block truncate">{s.contact?.name}</b><Address address={s.contact?.address} area={s.contact?.area} /><span className="block truncate text-xs text-muted">{[s.current_progress, s.frequency].filter(Boolean).join('・')}</span></span>
                {already ? <span className="flex shrink-0 items-center gap-1 text-sm text-terracotta"><Check size={15} />這天已排</span> : <span className="shrink-0 rounded-lg bg-terracotta-soft px-3 py-1.5 text-sm text-terracotta">{busy === s.id ? '排課中…' : '排這天'}</span>}
              </button>
            </li>
          )
        })}
        {tab === 'contacts' && visits.map(c => {
          const already = c.next_visit_date === date
          return (
            <li key={c.id}>
              <button disabled={already || !!busy} onClick={() => pickContact(c)} className="flex w-full items-center justify-between gap-3 py-3 text-left disabled:opacity-60">
                <span className="min-w-0"><b className="block truncate">{c.name}</b><Address address={c.address} area={c.area} /><span className="block text-xs text-muted">{already ? '' : c.next_visit_date ? `目前排在 ${labelDay(c.next_visit_date)}，會改到這天` : '還沒排下次'}</span></span>
                {already ? <span className="flex shrink-0 items-center gap-1 text-sm text-mustard"><Check size={15} />這天已排</span> : <span className="shrink-0 rounded-lg bg-[#F5ECD6] px-3 py-1.5 text-sm text-[#9A7524]">{busy === c.id ? '排入中…' : '排這天'}</span>}
              </button>
            </li>
          )
        })}
        {tab === 'students' && active.length === 0 && <li className="py-6 text-center text-sm text-muted">還沒有進行中的聖經學生</li>}
        {tab === 'contacts' && visits.length === 0 && <li className="py-6 text-center text-sm text-muted">還沒有持續中的續訪</li>}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-muted">聖經學生可以排很多天（適合時間不固定的學生）；續訪會把「下次探訪」改成這一天。排錯了，在那一天的名字旁邊按「取消」。</p>
      <button onClick={onClose} className="mt-3 h-12 w-full rounded-xl bg-card font-medium">完成</button>
      {ask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="anim-fade absolute inset-0 bg-ink/40" onClick={() => setAsk(null)} />
          <div role="alertdialog" aria-modal="true" className="anim-fade relative w-full max-w-xs rounded-2xl bg-paper p-5">
            <p className="leading-relaxed"><b>{ask.s.contact?.name}</b> 原本 <b className="tnum">{labelDay(ask.near)}</b> 有課（{ask.s.frequency}）。{labelDay(date)} 要怎麼排？</p>
            <div className="mt-4 grid gap-2">
              <button onClick={() => { setMove({ s: ask.s, from: ask.near }); setAsk(null) }} className="h-11 rounded-xl bg-terracotta font-medium text-white">把 {labelDay(ask.near)} 的課改到這天</button>
              <button onClick={() => pickStudent(ask.s)} className="h-11 rounded-xl border border-line font-medium">多加一次課</button>
              <button onClick={() => setAsk(null)} className="h-10 text-sm text-muted">取消</button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
    <RescheduleSheet student={move?.s ?? null} from={move?.from ?? date} to={date} onClose={() => setMove(null)} onSaved={onSaved} />
    </>
  )
}
