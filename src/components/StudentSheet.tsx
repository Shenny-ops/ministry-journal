import { useEffect, useMemo, useRef, useState } from 'react'
import { Sheet } from './Sheet'
import { Field, OptionalDate, inputCls, areaCls } from './Field'
import { baseName, listContacts, updateContact, type Contact } from '../data/contacts'
import { createStudentFromContact, createStudentWithContact, inVisitList, listStudents, studentStatusLabel, syncVisitStatus, updateStudent, STUDENT_STATUS, type Student, type StudentStatus } from '../data/students'
import { parseArea } from '../lib/geo'
import { labelDay, todayKey } from '../lib/dates'
import { FREQUENCIES, isRegular } from '../lib/schedule'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

interface Props {
  open: boolean
  /** 從續訪轉入時帶入的對象 */
  fromContact: { id: string; name: string } | null
  editing: Student | null
  onClose: () => void
  onSaved: (studentId: string) => void
}

export function StudentSheet({ open, fromContact, editing, onClose, onSaved }: Props) {
  const toast = useToast()
  const [ids, setIds] = useState({ s: '', c: '' })
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [start, setStart] = useState(todayKey())
  const [material, setMaterial] = useState('')
  const [progress, setProgress] = useState('')
  const [frequency, setFrequency] = useState('')
  const [next, setNext] = useState('')
  const [status, setStatus] = useState<StudentStatus>('active')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [people, setPeople] = useState<{ c: Contact; s: Student | null }[]>([])
  /** 新增時發現同名、選了「就是他」：改成把這位續訪轉成學生 */
  const [picked, setPicked] = useState<Contact | null>(null)
  /** 已經回答「不是同一位」的名字 */
  const [different, setDifferent] = useState('')
  const askRef = useRef<HTMLDivElement>(null)
  const adding = !editing && !fromContact
  const isNew = adding && !picked
  const source = fromContact ?? picked

  useEffect(() => {
    if (!open) return
    setIds({ s: crypto.randomUUID(), c: crypto.randomUUID() })
    setName(''); setAddress(''); setPhone('')
    setStart(editing?.start_date ?? todayKey()); setMaterial(editing?.study_material ?? '')
    setProgress(editing?.current_progress ?? ''); setFrequency(editing?.frequency ?? '每週一次')
    setPicked(null); setDifferent(''); setPeople([])
    if (!editing && !fromContact) {
      Promise.all([listContacts(), listStudents()])
        .then(([cs, ss]) => { const by = new Map(ss.map(s => [s.contact_id, s])); setPeople(cs.map(c => ({ c, s: by.get(c.id) ?? null }))) })
        .catch(() => {})
    }
    setNext(editing?.next_session_date ?? ''); setStatus(editing?.status ?? 'active'); setNotes(editing?.notes ?? '')
  }, [open, editing, fromContact])

  const base = baseName(name)
  const same = useMemo(() => isNew && base && base !== different ? people.filter(p => baseName(p.c.name) === base) : [], [isNew, base, different, people])

  async function save() {
    if (busy || (isNew && !name.trim()) || !start) return
    if (same.length) {
      askRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      toast('先選一下是不是同一位', 'error')
      return
    }
    setBusy(true)
    const input = {
      start_date: start, study_material: material.trim() || null, current_progress: progress.trim() || null,
      frequency: frequency.trim() || null, notes: notes.trim() || null, status, next_session_date: status === 'ended' ? null : next || null,
    }
    try {
      const ending = editing && editing.status !== 'ended' && status === 'ended'
      if (editing) { await syncVisitStatus(editing.contact_id, editing.status, status); await updateStudent(editing.id, input) }
      else if (source) {
        // 續訪原本沒填的地址、電話，用剛剛打的補上（已經有的不會動到）
        if (picked) {
          const fill: Parameters<typeof updateContact>[1] = {}
          if (!picked.address && address.trim()) { fill.address = address.trim(); if (!picked.area) fill.area = parseArea(address) || null }
          if (!picked.phone && phone.trim()) fill.phone = phone.trim()
          if (Object.keys(fill).length) await updateContact(picked.id, fill)
        }
        await createStudentFromContact(ids.s, source.id, input)
      }
      else await createStudentWithContact(ids.s, ids.c, {
        name: name.trim(), address: address.trim() || null, area: parseArea(address) || null, phone: phone.trim() || null,
        notes: null, status: 'active', interest: 0, first_contact_date: start, next_visit_date: null,
      }, input)
      toast(ending ? '課程已結束，續訪也一起結束了' : editing ? '已更新' : source ? `${source.name} 已轉成聖經學生` : '已新增聖經學生')
      onSaved(editing?.id ?? ids.s); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  const title = editing ? '編輯學生資料' : source ? `把 ${source.name} 轉成聖經學生` : '新增聖經學生'
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {source && <p className="-mt-2 mb-3 text-sm leading-relaxed text-muted">轉換後會從續訪名單移到「聖經學生」，只要在那裡管理就好。原本的姓名、地址和所有探訪紀錄都會保留。{picked && <button type="button" onClick={() => { setPicked(null); setDifferent(baseName(name)) }} className="ml-1 text-sage-deep underline underline-offset-4">選錯了，改成新增</button>}</p>}
      <div className="space-y-3">
        {isNew && <>
          <Field label="姓名或稱呼"><input value={name} onChange={e => setName(e.target.value)} maxLength={60} className={inputCls} /></Field>
          {same.length > 0 && (
            <div ref={askRef} role="group" aria-label="同名確認" className="rounded-2xl border border-mustard/60 bg-[#FBF4DF] p-3">
              <p className="text-sm font-bold text-[#8A6A22]">已經有同名的人，是同一位嗎？</p>
              <ul className="mt-1 divide-y divide-mustard/30">
                {same.map(({ c, s }) => {
                  const student = s && !inVisitList(c, s)
                  const last = c.last_visit_date ?? c.first_contact_date
                  return (
                    <li key={c.id} className="py-2.5">
                      <p className="font-bold">{c.name}<span className="ml-2 text-xs font-normal text-muted">{s && student ? `聖經學生・${studentStatusLabel(s.status)}` : s ? '續訪・上過聖經課程' : '續訪'}</span></p>
                      <p className="tnum text-xs leading-relaxed text-muted">{c.address || c.area || '沒有填地址'}{last && `・上次拜訪 ${labelDay(last)}`}</p>
                      {s
                        ? <button type="button" onClick={() => { onSaved(s.id); onClose() }} className="mt-2 h-10 w-full rounded-lg border border-sage-deep text-sm font-bold text-sage-deep">就是他，打開他的資料</button>
                        : <button type="button" onClick={() => setPicked(c)} className="mt-2 h-10 w-full rounded-lg bg-sage-deep text-sm font-bold text-white">就是他，直接轉成聖經學生</button>}
                    </li>
                  )
                })}
              </ul>
              <button type="button" onClick={() => setDifferent(base)} className="h-10 w-full text-sm text-muted">不是，這是另一個人</button>
            </div>
          )}
          <Field label="地址（選填）"><input value={address} onChange={e => setAddress(e.target.value)} maxLength={200} className={inputCls} /></Field>
          <Field label="電話或聯絡方式（選填）"><input value={phone} onChange={e => setPhone(e.target.value)} maxLength={60} inputMode="tel" className={inputCls} /></Field>
          {!same.length && <p className="text-xs text-muted">如果這位原本就在續訪名單裡，打上姓名就會問你要不要直接轉換。</p>}
        </>}
        <Field label="開始日期"><input type="date" value={start} max={todayKey()} onChange={e => setStart(e.target.value)} className={inputCls} /></Field>
        {status !== 'ended' && <Field as="div" label="下次上課"><OptionalDate value={next} onChange={setNext} label="下次上課" />
          {!next && isRegular(frequency) && <p className="mt-1 text-xs text-muted">空著的話，會依「{frequency}」從上次上課自動排。不想自動排，頻率請選「不固定」，或把狀態改成「暫停」。</p>}
        </Field>}
        <Field label="使用的教材"><input value={material} onChange={e => setMaterial(e.target.value)} maxLength={100} placeholder="例如：教材名稱" className={inputCls} /></Field>
        <Field label="目前進度"><input value={progress} onChange={e => setProgress(e.target.value)} maxLength={100} placeholder="例如：第 5 課" className={inputCls} /></Field>
        <Field as="div" label="上課頻率" hint="固定頻率會自動排出之後的上課日">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-card p-1">
            {FREQUENCIES.map(f => (
              <button type="button" key={f} onClick={() => setFrequency(f)}
                className={`h-10 rounded-lg text-[0.8rem] font-medium ${frequency === f ? 'bg-sage-deep text-white' : 'text-muted'}`}>{f.replace('一次', '')}</button>
            ))}
          </div>
        </Field>
        {editing && (
          <Field as="div" label="狀態">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-card p-1">
              {STUDENT_STATUS.map(s => (
                <button type="button" key={s.id} onClick={() => setStatus(s.id)} className={`h-10 rounded-lg text-sm font-medium ${status === s.id ? 'bg-sage-deep text-white' : 'text-muted'}`}>{s.label}</button>
              ))}
            </div>
            {status === 'ended' && editing.status !== 'ended' && <p className="mt-1 text-xs leading-relaxed text-muted">續訪也會一起結束，不用再另外設定。如果還想繼續拜訪他，儲存後按「轉回續訪」。</p>}
          </Field>
        )}
        <Field label="備註"><textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={2} className={areaCls} /></Field>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
        <button onClick={save} disabled={busy || (isNew && !name.trim())} className="h-12 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '儲存'}</button>
      </div>
    </Sheet>
  )
}
