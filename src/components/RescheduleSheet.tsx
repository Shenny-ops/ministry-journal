import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { inputCls } from './Field'
import { moveSession, type Student } from '../data/students'
import { labelDay, todayKey, fromKey, WEEK } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

/** 固定頻率的學生改期：問「只改這次」還是「這次和之後都改」 */
export function RescheduleSheet({ student, from, to: initialTo, onClose, onSaved }: {
  student: Student | null; from: string; to?: string; onClose: () => void; onSaved: () => void
}) {
  const toast = useToast()
  const today = todayKey()
  const [to, setTo] = useState('')
  const [mode, setMode] = useState<'once' | 'all'>('once')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (student) { setTo(initialTo ?? ''); setMode('once') } }, [student, initialTo])

  const wk = (k: string) => `星期${WEEK[fromKey(k).getDay()]}`
  async function save() {
    if (!student || !to || to === from || busy) return
    setBusy(true)
    try {
      await moveSession(student, from, to, mode)
      toast(mode === 'once' ? `${labelDay(from)} 的課改到 ${labelDay(to)}，之後照原本節奏` : `之後改成從 ${labelDay(to)} 開始，${student.frequency}`)
      onSaved(); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  return (
    <Sheet open={student !== null} onClose={onClose} title={student ? `${student.contact?.name}・改期` : '改期'}>
      <p className="text-sm text-muted">原本：<b className="tnum text-ink">{labelDay(from)}</b>（{student?.frequency}）</p>
      <label className="mt-3 block">
        <span className="mb-1 block text-sm text-muted">改到哪一天？</span>
        <input type="date" value={to} min={today} onChange={e => setTo(e.target.value)} className={inputCls} />
      </label>
      <div className="mt-4 space-y-2">
        {([
          ['once', '只改這一次', `${labelDay(from)} 不上課，改到 ${to ? labelDay(to) : '新的日子'}，之後照原本的節奏`],
          ['all', '這次和之後都改', to ? `從 ${labelDay(to)} 開始，之後都在${wk(to)}（${student?.frequency}）` : '從新的日子開始，照同樣頻率重新排'],
        ] as ['once' | 'all', string, string][]).map(([k, t, d]) => (
          <button type="button" key={k} onClick={() => setMode(k)}
            className={`w-full rounded-xl border p-3 text-left ${mode === k ? 'border-terracotta bg-terracotta-soft' : 'border-line'}`}>
            <b className={mode === k ? 'text-terracotta' : ''}>{t}</b>
            <span className="tnum mt-0.5 block text-sm text-muted">{d}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
        <button onClick={save} disabled={!to || to === from || busy} className="h-12 rounded-xl bg-terracotta font-bold text-white disabled:opacity-40">{busy ? '改期中…' : '確定改期'}</button>
      </div>
    </Sheet>
  )
}
