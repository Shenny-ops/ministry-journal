import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { Field, OptionalDate, inputCls, areaCls } from './Field'
import { createStudentFromContact, createStudentWithContact, syncVisitStatus, updateStudent, STUDENT_STATUS, type Student, type StudentStatus } from '../data/students'
import { parseArea } from '../lib/geo'
import { todayKey } from '../lib/dates'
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
  const isNew = !editing && !fromContact

  useEffect(() => {
    if (!open) return
    setIds({ s: crypto.randomUUID(), c: crypto.randomUUID() })
    setName(''); setAddress(''); setPhone('')
    setStart(editing?.start_date ?? todayKey()); setMaterial(editing?.study_material ?? '')
    setProgress(editing?.current_progress ?? ''); setFrequency(editing?.frequency ?? '每週一次')
    setNext(editing?.next_session_date ?? ''); setStatus(editing?.status ?? 'active'); setNotes(editing?.notes ?? '')
  }, [open, editing, fromContact])

  async function save() {
    if (busy || (isNew && !name.trim()) || !start) return
    setBusy(true)
    const input = {
      start_date: start, study_material: material.trim() || null, current_progress: progress.trim() || null,
      frequency: frequency.trim() || null, notes: notes.trim() || null, status, next_session_date: status === 'ended' ? null : next || null,
    }
    try {
      const ending = editing && editing.status !== 'ended' && status === 'ended'
      if (editing) { await syncVisitStatus(editing.contact_id, editing.status, status); await updateStudent(editing.id, input) }
      else if (fromContact) await createStudentFromContact(ids.s, fromContact.id, input)
      else await createStudentWithContact(ids.s, ids.c, {
        name: name.trim(), address: address.trim() || null, area: parseArea(address) || null, phone: phone.trim() || null,
        notes: null, status: 'active', interest: 0, first_contact_date: start, next_visit_date: null,
      }, input)
      toast(ending ? '課程已結束，續訪也一起結束了' : editing ? '已更新' : fromContact ? `${fromContact.name} 已轉成聖經學生` : '已新增聖經學生')
      onSaved(editing?.id ?? ids.s); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  const title = editing ? '編輯學生資料' : fromContact ? `把 ${fromContact.name} 轉成聖經學生` : '新增聖經學生'
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {fromContact && <p className="-mt-2 mb-3 text-sm leading-relaxed text-muted">轉換後會從續訪名單移到「聖經學生」，只要在那裡管理就好。原本的姓名、地址和所有探訪紀錄都會保留。</p>}
      <div className="space-y-3">
        {isNew && <>
          <Field label="姓名或稱呼"><input value={name} onChange={e => setName(e.target.value)} maxLength={60} className={inputCls} /></Field>
          <Field label="地址（選填）"><input value={address} onChange={e => setAddress(e.target.value)} maxLength={200} className={inputCls} /></Field>
          <Field label="電話或聯絡方式（選填）"><input value={phone} onChange={e => setPhone(e.target.value)} maxLength={60} inputMode="tel" className={inputCls} /></Field>
          <p className="text-xs text-muted">如果這位原本就在續訪名單裡，請到他的續訪頁按「轉成聖經學生」，才不會重複建立。</p>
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
