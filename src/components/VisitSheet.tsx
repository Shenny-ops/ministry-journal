import { useEffect, useState } from 'react'
import { Sheet, Confirm } from './Sheet'
import { Field, OptionalDate, inputCls } from './Field'
import { VisitFields, emptyVisit, type VisitDraft } from './VisitFields'
import { Trash2 } from './icons'
import { createVisit, deleteVisit, updateContact, updateVisit, type Visit } from '../data/contacts'
import { todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

interface Props { open: boolean; contactId: string; title?: string; currentNext: string | null; /** 由「聖經學生」管理，不排下次探訪 */ managed?: boolean; editing: Visit | null; onClose: () => void; onSaved: () => void }

export function VisitSheet({ open, contactId, title, currentNext, managed = false, editing, onClose, onSaved }: Props) {
  const toast = useToast()
  const [id, setId] = useState('')
  const [date, setDate] = useState(todayKey())
  const [draft, setDraft] = useState<VisitDraft>(emptyVisit)
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [notHome, setNotHome] = useState(false)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setId(crypto.randomUUID())
    setDate(editing?.visit_date ?? todayKey()); setDraft({ discussion: editing?.discussion ?? '', scripture: editing?.scripture ?? '', reaction: editing?.reaction ?? '', qualities: editing?.qualities ?? '', plan: editing?.follow_up_plan ?? '' })
    setNotHome(editing?.not_home ?? false)
    setNext(editing ? (currentNext ?? '') : '')
  }, [open, editing, currentNext])

  async function save() {
    if (busy || !date || date > todayKey()) return
    setBusy(true)
    const input = { visit_date: date, discussion: draft.discussion.trim() || null, scripture: draft.scripture.trim() || null, reaction: draft.reaction.trim() || null, follow_up_plan: draft.plan.trim() || null, qualities: draft.qualities.trim() || null, not_home: notHome }
    try {
      if (editing) await updateVisit(editing.id, input)
      else await createVisit(id, contactId, input)
      // 下次探訪日期存在續訪對象上；新增探訪且沒填下次日期時，清掉已經過去的舊日期
      if (managed) { /* 聖經學生的下次日期在學生頁設定 */ }
      else if (next) await updateContact(contactId, { next_visit_date: next })
      else if (!editing && currentNext && (currentNext <= date || currentNext < todayKey())) await updateContact(contactId, { next_visit_date: null })
      toast(editing ? '已更新' : '已記錄這次探訪')
      onSaved(); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }
  async function remove() {
    if (!editing) return
    try { await deleteVisit(editing.id); toast('已刪除'); setConfirm(false); onSaved(); onClose() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={editing ? (notHome ? '編輯紀錄（不在家）' : '編輯探訪紀錄') : title ?? '新增探訪紀錄'}>
        <div className="space-y-3">
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={notHome} onChange={e => setNotHome(e.target.checked)} className="h-5 w-5 accent-[#8F8880]" />這次不在家
          </label>
          <Field label="探訪日期"><input type="date" value={date} max={todayKey()} onChange={e => setDate(e.target.value)} className={inputCls} /></Field>
          <VisitFields value={draft} onChange={setDraft} />
          {!managed && <Field as="div" label="下次預計探訪" hint="會更新到名單上"><OptionalDate value={next} onChange={setNext} label="下次預計探訪" /></Field>}
        </div>
        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
          <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
          <button onClick={save} disabled={busy || date > todayKey()} className="h-12 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '儲存'}</button>
        </div>
        {editing && (
          <button onClick={() => setConfirm(true)} className="mx-auto mt-3 flex h-11 items-center gap-1.5 px-3 text-sm text-danger"><Trash2 size={16} /> 刪除這次紀錄</button>
        )}
      </Sheet>
      <Confirm open={confirm} text="確定要刪除這次探訪紀錄嗎？" okLabel="刪除" onOk={remove} onCancel={() => setConfirm(false)} />
    </>
  )
}
