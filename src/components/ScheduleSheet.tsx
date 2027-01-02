import { useEffect, useRef, useState } from 'react'
import { Sheet } from './Sheet'
import { BookOpen, MapPin, Check } from './icons'
import { inVisitList, setExtra, type Student } from '../data/students'
import { updateContact, type Contact } from '../data/contacts'
import { projectedDates, isRegular } from '../lib/schedule'
import { RescheduleSheet } from './RescheduleSheet'
import { fromKey, toKey } from '../lib/dates'
import { labelDay, todayKey } from '../lib/dates'
import { placeArea, placePos, type EntryPlace } from '../data/places'
import { byNear, nearness } from '../lib/route'
import { fmtDistance } from '../lib/geo'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

/** 名字下面的地址；沒填地址就顯示地區，都沒有就不顯示 */
function Address({ address, area }: { address?: string | null; area?: string | null }) {
  const text = address || area
  return text ? <span className="block text-sm leading-snug break-words text-ink/75">{text}</span> : null
}

/** 「沒填地區」的篩選值（不會和真的地區名稱重複） */
const NO_AREA = ''

/** 在月曆某一天排聖經課程或續訪 */
export function ScheduleSheet({ open, date, first, place, students, contacts, onClose, onSaved }: {
  /** first：打開時先看哪一欄；place：這天的傳道地點（有的話續訪依遠近排） */
  open: boolean; date: string; first: 'students' | 'contacts'; place: EntryPlace | null; students: Student[]; contacts: Contact[]; onClose: () => void; onSaved: () => void
}) {
  const toast = useToast()
  const today = todayKey()
  const [tab, setTab] = useState<'students' | 'contacts'>('students')
  const [busy, setBusy] = useState('')
  /** 續訪只看哪一區；null＝全部 */
  const [only, setOnly] = useState<string | null>(null)
  // 篩選後名單變短時保留原本高度，地區按鈕才不會跟著往下跑
  const listRef = useRef<HTMLUListElement>(null)
  const [keepH, setKeepH] = useState(0)
  useEffect(() => { if (open) { setTab(first); setOnly(null); setKeepH(0) } }, [open, first])
  const [ask, setAsk] = useState<{ s: Student; near: string } | null>(null)
  const [move, setMove] = useState<{ s: Student; from: string } | null>(null)
  // 只列進行中的；聖經學生不放進續訪這一欄，除非已經「轉回續訪」
  const active = students.filter(s => s.status === 'active')
  const byContact = new Map(students.map(s => [s.contact_id, s]))
  const pos = placePos(place), area = placeArea(place)
  const visits = contacts.filter(c => c.status === 'active' && inVisitList(c, byContact.get(c.id)))
    .map(c => ({ c, ...nearness(pos, area, c) }))
  if (place) visits.sort(byNear)
  const count = new Map<string, number>()
  for (const { c } of visits) count.set(c.area ?? NO_AREA, (count.get(c.area ?? NO_AREA) ?? 0) + 1)
  // 人數多的區排前面，沒填地區的放最後
  const areas = [...count.entries()].sort((a, b) => Number(a[0] === NO_AREA) - Number(b[0] === NO_AREA) || b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
  const picked = only !== null && count.has(only) ? only : null
  const shown = picked === null ? visits : visits.filter(({ c }) => (c.area ?? NO_AREA) === picked)
  function pickArea(a: string | null) {
    if (picked === null) setKeepH(listRef.current?.offsetHeight ?? 0)
    setOnly(a)
  }
  const chip = (on: boolean) => `tnum h-9 shrink-0 rounded-full border px-3.5 text-sm ${on ? 'border-mustard bg-[#F5ECD6] font-bold text-[#8A6A22]' : 'border-line'}`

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
      {tab === 'contacts' && count.size > 0 && !(count.size === 1 && count.has(NO_AREA)) && (
        <div role="group" aria-label="篩選地區" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 md:-mx-7 md:px-7">
          <button onClick={() => pickArea(null)} aria-pressed={picked === null} className={chip(picked === null)}>全部 <span className="font-normal opacity-75">{visits.length}</span></button>
          {areas.map(([a, n]) => (
            <button key={a} onClick={() => pickArea(picked === a ? null : a)} aria-pressed={picked === a} className={chip(picked === a)}>{a || '沒填地區'} <span className="font-normal opacity-75">{n}</span></button>
          ))}
        </div>
      )}
      <ul ref={listRef} style={tab === 'contacts' && picked !== null && keepH ? { minHeight: keepH } : undefined} className="mt-3 max-h-[50dvh] divide-y divide-line overflow-y-auto">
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
        {tab === 'contacts' && shown.map(({ c, d }) => {
          const already = c.next_visit_date === date
          return (
            <li key={c.id}>
              <button disabled={already || !!busy} onClick={() => pickContact(c)} className="flex w-full items-center justify-between gap-3 py-3 text-left disabled:opacity-60">
                <span className="min-w-0"><b className="block truncate">{c.name}</b><Address address={c.address} area={c.area} />{Number.isFinite(d) && <span className="tnum block text-xs text-sage-deep">離傳道地點約 {fmtDistance(d)}</span>}<span className="block text-xs text-muted">{already ? '' : c.next_visit_date ? `目前排在 ${labelDay(c.next_visit_date)}，會改到這天` : '還沒排下次'}</span></span>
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
