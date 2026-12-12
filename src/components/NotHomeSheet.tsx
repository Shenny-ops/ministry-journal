import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { Field, inputCls } from './Field'
import { createVisit, updateContact } from '../data/contacts'
import { fromKey, labelDay, toKey, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

const addDays = (k: string, n: number) => { const d = fromKey(k); return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)) }

/** 不在家：記一筆探訪紀錄，順便排下次 */
export function NotHomeSheet({ contact, date, onClose, onSaved }: { contact: { id: string; name: string } | null; date?: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const today = todayKey()
  const [id, setId] = useState('')
  const [day, setDay] = useState(today)
  const [note, setNote] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!contact) return
    const d = date && date <= today ? date : today
    setId(crypto.randomUUID()); setDay(d); setNote(''); setNext(addDays(d, 7))
  }, [contact, date, today])

  const options = [
    { label: '明天', v: addDays(day, 1) },
    { label: '3 天後', v: addDays(day, 3) },
    { label: '一週後', v: addDays(day, 7) },
    { label: '先不排', v: '' },
  ]

  async function save() {
    if (!contact || busy || day > today) return
    setBusy(true)
    try {
      await createVisit(id, contact.id, { visit_date: day, discussion: null, scripture: null, reaction: null, follow_up_plan: note.trim() || null, not_home: true })
      await updateContact(contact.id, { next_visit_date: next || null })
      toast(next ? `已記錄不在家，下次 ${labelDay(next)}` : '已記錄不在家')
      onSaved(); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  return (
    <Sheet open={contact !== null} onClose={onClose} title={contact ? `${contact.name}・不在家` : '不在家'}>
      <div className="space-y-3">
        <Field label="日期"><input type="date" value={day} max={today} onChange={e => { setDay(e.target.value); if (next) setNext(addDays(e.target.value, 7)) }} className={inputCls} /></Field>
        <Field label="備註（選填）"><input value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="例如：有留單張、鄰居說晚上在家" className={inputCls} /></Field>
        <div>
          <p className="mb-1 text-sm text-muted">下次什麼時候再去？</p>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-card p-1">
            {options.map(o => (
              <button type="button" key={o.label} onClick={() => setNext(o.v)}
                className={`h-10 rounded-lg text-sm font-medium ${next === o.v ? 'bg-sage-deep text-white' : 'text-muted'}`}>{o.label}</button>
            ))}
          </div>
          <input type="date" value={next} onChange={e => setNext(e.target.value)} aria-label="自己選下次日期" className={`${inputCls} mt-2`} />
          <p className="mt-1 text-xs text-muted">{next ? `下次探訪：${labelDay(next)}` : '先不排下次探訪'}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
        <button onClick={save} disabled={busy || day > today} className="h-12 rounded-xl bg-stone font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '記錄不在家'}</button>
      </div>
    </Sheet>
  )
}
