import { useEffect, useState } from 'react'
import { MapPin } from './icons'
import { Sheet } from './Sheet'
import { Field, OptionalDate } from './Field'
import { VisitSheet } from './VisitSheet'
import { NotHomeSheet } from './NotHomeSheet'
import { updateContact, type Contact } from '../data/contacts'
import { addDays, fromKey, labelDay, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

const daysAgo = (k: string, today: string) => Math.round((fromKey(today).getTime() - fromKey(k).getTime()) / 864e5)

/** 首頁提醒：預計探訪的日子過了，還沒有紀錄的續訪。預設收起來，不佔月曆的位置 */
export function OverdueVisits({ contacts, onOpen, onChanged }: { contacts: Contact[]; onOpen: (id: string) => void; onChanged: () => void }) {
  const today = todayKey()
  const [open, setOpen] = useState(false)
  const [went, setWent] = useState<Contact | null>(null)
  const [away, setAway] = useState<Contact | null>(null)
  const [move, setMove] = useState<Contact | null>(null)
  const names = contacts.slice(0, 3).map(c => c.name).join('、')

  return (
    <>
      {contacts.length > 0 && (
        <section className="mt-3 rounded-2xl border border-mustard/50 bg-paper p-3" data-tour="overdue">
          <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-1 text-left">
            <span className="min-w-0">
              <b className="block text-[#8A6A22]">有 {contacts.length} 位續訪過了預計日期</b>
              <span className="block truncate text-xs text-muted">{open ? '去過了就補一筆紀錄，還沒去可以改個日期' : `${names}${contacts.length > 3 ? ' 等' : ''}`}</span>
            </span>
            <span className="shrink-0 text-sm text-muted">{open ? '收起' : '展開'}</span>
          </button>
          {open && (
            <ul className="mt-2 divide-y divide-line">
              {contacts.map(c => (
                <li key={c.id} className="py-2.5">
                  <button onClick={() => onOpen(c.id)} className="flex w-full items-center gap-2 px-1 text-left">
                    <MapPin size={16} className="shrink-0 text-mustard" />
                    <span className="min-w-0 flex-1"><b className="block truncate">{c.name}</b>{(c.area || c.address) && <span className="block truncate text-xs text-muted">{c.address || c.area}</span>}</span>
                    <span className="tnum shrink-0 text-right text-sm text-muted">{labelDay(c.next_visit_date!)}<span className="block text-xs">過了 {daysAgo(c.next_visit_date!, today)} 天</span></span>
                  </button>
                  <div className="mt-2 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
                    <button onClick={() => setWent(c)} className="h-10 rounded-lg bg-sage-deep text-sm font-bold text-white">去了，寫紀錄</button>
                    <button onClick={() => setAway(c)} className="h-10 rounded-lg border border-line text-sm text-stone">不在家</button>
                    <button onClick={() => setMove(c)} className="h-10 rounded-lg border border-line text-sm">改日期</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <VisitSheet open={went !== null} contactId={went?.id ?? ''} title={went ? `${went.name}・探訪紀錄` : undefined} currentNext={went?.next_visit_date ?? null} editing={null} onClose={() => setWent(null)} onSaved={onChanged} />
      <NotHomeSheet contact={away ? { id: away.id, name: away.name } : null} onClose={() => setAway(null)} onSaved={onChanged} />
      <MoveSheet contact={move} onClose={() => setMove(null)} onSaved={onChanged} />
    </>
  )
}

/** 改下次探訪的日期 */
function MoveSheet({ contact, onClose, onSaved }: { contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const today = todayKey()
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (contact) setNext(today) }, [contact, today])
  const options = [
    { label: '今天', v: today }, { label: '明天', v: addDays(today, 1) },
    { label: '3 天後', v: addDays(today, 3) }, { label: '一週後', v: addDays(today, 7) },
  ]
  async function save(date: string | null) {
    if (!contact || busy) return
    setBusy(true)
    try {
      await updateContact(contact.id, { next_visit_date: date })
      toast(date ? `${contact.name} 改到 ${labelDay(date)}` : `${contact.name} 先不排，仍在續訪名單`)
      onSaved(); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }
  return (
    <Sheet open={contact !== null} onClose={onClose} title={contact ? `${contact.name} 改到哪一天？` : ''}>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-card p-1">
        {options.map(o => (
          <button type="button" key={o.label} onClick={() => setNext(o.v)}
            className={`h-10 rounded-lg text-sm font-medium ${next === o.v ? 'bg-sage-deep text-white' : 'text-muted'}`}>{o.label}</button>
        ))}
      </div>
      <div className="mt-3"><Field as="div" label="或選其他日期"><OptionalDate value={next} min={today} onChange={setNext} label="日期" /></Field></div>
      <button onClick={() => save(next)} disabled={busy || !next || next < today} className="mt-4 h-12 w-full rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{next && next >= today ? `改到 ${labelDay(next)}` : '選一個日期'}</button>
      <button onClick={() => save(null)} disabled={busy} className="mt-1 h-11 w-full text-sm text-muted">先不排日期（仍留在續訪名單）</button>
    </Sheet>
  )
}
