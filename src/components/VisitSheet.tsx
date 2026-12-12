import { useEffect, useState } from 'react'
import { Sheet, Confirm } from './Sheet'
import { Field, inputCls, areaCls } from './Field'
import { Trash2 } from './icons'
import { createVisit, deleteVisit, updateContact, updateVisit, type Visit } from '../data/contacts'
import { todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

interface Props { open: boolean; contactId: string; currentNext: string | null; editing: Visit | null; onClose: () => void; onSaved: () => void }

export function VisitSheet({ open, contactId, currentNext, editing, onClose, onSaved }: Props) {
  const toast = useToast()
  const [id, setId] = useState('')
  const [date, setDate] = useState(todayKey())
  const [discussion, setDiscussion] = useState('')
  const [scripture, setScripture] = useState('')
  const [reaction, setReaction] = useState('')
  const [plan, setPlan] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [notHome, setNotHome] = useState(false)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setId(crypto.randomUUID())
    setDate(editing?.visit_date ?? todayKey()); setDiscussion(editing?.discussion ?? ''); setScripture(editing?.scripture ?? '')
    setReaction(editing?.reaction ?? ''); setPlan(editing?.follow_up_plan ?? ''); setNotHome(editing?.not_home ?? false)
    setNext(editing ? (currentNext ?? '') : '')
  }, [open, editing, currentNext])

  async function save() {
    if (busy || !date || date > todayKey()) return
    setBusy(true)
    const input = { visit_date: date, discussion: discussion.trim() || null, scripture: scripture.trim() || null, reaction: reaction.trim() || null, follow_up_plan: plan.trim() || null, not_home: notHome }
    try {
      if (editing) await updateVisit(editing.id, input)
      else await createVisit(id, contactId, input)
      // 下次探訪日期存在續訪對象上；新增探訪且沒填下次日期時，清掉已經過去的舊日期
      if (next) await updateContact(contactId, { next_visit_date: next })
      else if (!editing && currentNext && currentNext <= date) await updateContact(contactId, { next_visit_date: null })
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
      <Sheet open={open} onClose={onClose} title={editing ? (notHome ? '編輯紀錄（不在家）' : '編輯探訪紀錄') : '新增探訪紀錄'}>
        <div className="space-y-3">
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={notHome} onChange={e => setNotHome(e.target.checked)} className="h-5 w-5 accent-[#8F8880]" />這次不在家
          </label>
          <Field label="探訪日期"><input type="date" value={date} max={todayKey()} onChange={e => setDate(e.target.value)} className={inputCls} /></Field>
          <Field label="談了什麼"><textarea value={discussion} onChange={e => setDiscussion(e.target.value)} maxLength={2000} rows={2} placeholder="例如：談到家庭幸福的祕訣" className={areaCls} /></Field>
          <Field label="分享的經文"><input value={scripture} onChange={e => setScripture(e.target.value)} maxLength={200} placeholder="例如：詩篇 37:29" className={inputCls} /></Field>
          <Field label="對方的反應、感興趣的主題"><textarea value={reaction} onChange={e => setReaction(e.target.value)} maxLength={1000} rows={2} className={areaCls} /></Field>
          <Field label="下次計畫"><textarea value={plan} onChange={e => setPlan(e.target.value)} maxLength={1000} rows={2} placeholder="例如：帶〈家庭幸福〉手冊" className={areaCls} /></Field>
          <Field label="下次預計探訪" hint="會更新到名單上"><input type="date" value={next} onChange={e => setNext(e.target.value)} className={inputCls} /></Field>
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
