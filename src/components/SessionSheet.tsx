import { useEffect, useState } from 'react'
import { Sheet, Confirm } from './Sheet'
import { Field, inputCls, areaCls } from './Field'
import { Trash2 } from './icons'
import { createSession, deleteSession, updateSession, updateStudent, type Session, type Student } from '../data/students'
import { labelDay, todayKey } from '../lib/dates'
import { nextAfter } from '../lib/schedule'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

export function SessionSheet({ open, student, editing, onClose, onSaved }: { open: boolean; student: Student; editing: Session | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [id, setId] = useState('')
  const [date, setDate] = useState(todayKey())
  const [material, setMaterial] = useState('')
  const [content, setContent] = useState('')
  const [progress, setProgress] = useState('')
  const [notes, setNotes] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setId(crypto.randomUUID())
    setDate(editing?.session_date ?? todayKey()); setMaterial(editing?.material ?? student.study_material ?? '')
    setContent(editing?.content ?? ''); setProgress(editing?.progress ?? ''); setNotes(editing?.notes ?? '')
    setNext(editing ? (student.next_session_date ?? '') : (nextAfter(todayKey(), student.frequency) ?? ''))
  }, [open, editing, student])

  async function save() {
    if (busy || !date || date > todayKey()) return
    setBusy(true)
    const input = { session_date: date, material: material.trim() || null, content: content.trim() || null, progress: progress.trim() || null, notes: notes.trim() || null }
    try {
      if (editing) await updateSession(editing.id, input)
      else await createSession(id, student.id, input)
      // 進度和下次上課日期同步到學生資料
      const patch: { current_progress?: string; next_session_date?: string | null } = {}
      if (input.progress && !editing) patch.current_progress = input.progress
      if (next) patch.next_session_date = next
      else if (!editing && student.next_session_date && student.next_session_date <= date) patch.next_session_date = null
      if (Object.keys(patch).length) await updateStudent(student.id, patch)
      toast(editing ? '已更新' : '已記錄這次課程')
      onSaved(); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }
  async function remove() {
    if (!editing) return
    try { await deleteSession(editing.id); toast('已刪除'); setConfirm(false); onSaved(); onClose() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={editing ? '編輯課程紀錄' : '新增課程紀錄'}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="上課日期"><input type="date" value={date} max={todayKey()} onChange={e => { setDate(e.target.value); if (!editing && e.target.value) setNext(nextAfter(e.target.value, student.frequency) ?? next) }} className={inputCls} /></Field>
            <Field label="這次進度"><input value={progress} onChange={e => setProgress(e.target.value)} maxLength={100} placeholder={student.current_progress ? `上次：${student.current_progress}` : '例如：第 6 課'} className={inputCls} /></Field>
          </div>
          <Field label="使用教材"><input value={material} onChange={e => setMaterial(e.target.value)} maxLength={100} className={inputCls} /></Field>
          <Field label="本次學習內容"><textarea value={content} onChange={e => setContent(e.target.value)} maxLength={2000} rows={3} className={areaCls} /></Field>
          <Field label="備註"><textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="例如：對復活的希望很感動" className={areaCls} /></Field>
          <Field label="下次上課" hint={!editing && next && student.frequency && nextAfter(date, student.frequency) === next ? `依「${student.frequency}」自動排在 ${labelDay(next)}` : '會更新到學生資料'}><input type="date" value={next} onChange={e => setNext(e.target.value)} className={inputCls} /></Field>
        </div>
        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
          <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
          <button onClick={save} disabled={busy || date > todayKey()} className="h-12 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '儲存'}</button>
        </div>
        {editing && <button onClick={() => setConfirm(true)} className="mx-auto mt-3 flex h-11 items-center gap-1.5 px-3 text-sm text-danger"><Trash2 size={16} /> 刪除這次紀錄</button>}
      </Sheet>
      <Confirm open={confirm} text="確定要刪除這次課程紀錄嗎？" okLabel="刪除" onOk={remove} onCancel={() => setConfirm(false)} />
    </>
  )
}
