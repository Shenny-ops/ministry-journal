import { useEffect, useState, type ReactNode } from 'react'
import { Sheet } from './Sheet'
import { ChevronLeft, ChevronRight, Minus, Plus, Check } from './icons'
import { listEntries } from '../data/entries'
import { getReport, saveReport, type MonthlyReport } from '../data/reports'
import { getDisplayName, saveDisplayName } from '../data/profile'
import { CATEGORIES, isCredit } from '../lib/categories'
import { monthKey, todayKey } from '../lib/dates'
import { fmtLong } from '../lib/time'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

interface Props {
  open: boolean
  initial: { y: number; m0: number }
  userId: string
  onClose: () => void
  onChanged: () => void
}

const pad = (n: number) => String(n).padStart(2, '0')

export function ReportSheet({ open, initial, userId, onClose, onChanged }: Props) {
  const toast = useToast()
  const [m, setM] = useState(initial)
  const [name, setName] = useState('')
  const [savedName, setSavedName] = useState('')
  const [ministry, setMinistry] = useState(0)
  const [credits, setCredits] = useState<{ label: string; min: number }[]>([])
  const [report, setReport] = useState<MonthlyReport | null>(null)
  const [studies, setStudies] = useState(0)
  const [loading, setLoading] = useState(true)

  const first = `${m.y}-${pad(m.m0 + 1)}-01`
  const last = `${m.y}-${pad(m.m0 + 1)}-${pad(new Date(m.y, m.m0 + 1, 0).getDate())}`
  const isLatest = monthKey(m.y, m.m0) >= todayKey().slice(0, 7)

  useEffect(() => { if (open) setM(initial) }, [open, initial])
  useEffect(() => { if (open) getDisplayName().then(n => { setName(n); setSavedName(n) }).catch(() => {}) }, [open])
  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    Promise.all([listEntries(first, last), getReport(first)]).then(([list, r]) => {
      if (!alive) return
      const done = list.filter(e => !e.planned)
      setMinistry(done.filter(e => e.category === 'ministry').reduce((s, e) => s + e.duration_minutes, 0))
      setCredits(CATEGORIES.filter(c => isCredit(c.id))
        .map(c => ({ label: c.label, min: done.filter(e => e.category === c.id).reduce((s, e) => s + e.duration_minutes, 0) }))
        .filter(c => c.min > 0))
      setReport(r); setStudies(r?.bible_studies ?? 0)
    }).catch(e => toast(friendlyError(e), 'error')).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [open, first, last, toast])

  const shift = (n: number) => setM(v => { const d = new Date(v.y, v.m0 + n, 1); return { y: d.getFullYear(), m0: d.getMonth() } })
  const note = credits.length ? '折抵 ' + credits.map(c => `${c.label} ${fmtLong(c.min)}`).join('、') : '無'
  const text = [
    '傳道報告',
    `名字：${name.trim()}`,
    `月份：${m.y} 年 ${m.m0 + 1} 月`,
    `時間：${ministry ? fmtLong(ministry) : '0 小時'}`,
    `聖經學生：${studies}`,
    `備註：${note}`,
  ].join('\n')

  async function persist(patch: Partial<MonthlyReport>) {
    const next = { month: first, bible_studies: studies, sent_at: report?.sent_at ?? null, ...patch }
    await saveReport(next)
    setReport(next)
    onChanged()
  }
  async function changeStudies(n: number) {
    const v = Math.max(0, Math.min(99, n))
    setStudies(v)
    try { await persist({ bible_studies: v }) } catch (e) { toast(friendlyError(e), 'error') }
  }
  async function blurName() {
    if (name.trim() === savedName.trim()) return
    try { await saveDisplayName(userId, name); setSavedName(name) } catch (e) { toast(friendlyError(e), 'error') }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); toast('已複製，可以貼到 LINE 了') }
    catch { toast('無法自動複製，請長按下方文字複製', 'error') }
  }
  async function toggleSent() {
    try {
      const sent = report?.sent_at ? null : new Date().toISOString()
      await persist({ sent_at: sent })
      toast(sent ? '已標記為交了' : '已改回未交')
    } catch (e) { toast(friendlyError(e), 'error') }
  }

  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex min-h-12 items-center justify-between gap-3 py-1.5">
      <span className="shrink-0 text-muted">{label}</span>
      <div className="min-w-0 text-right">{children}</div>
    </div>
  )

  return (
    <Sheet open={open} onClose={onClose} title="傳道報告">
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => shift(-1)} aria-label="上個月" className="grid h-10 w-10 place-items-center text-caramel"><ChevronLeft size={22} /></button>
        <span className="tnum font-bold text-caramel">{m.y} 年 {m.m0 + 1} 月</span>
        <button onClick={() => shift(1)} disabled={isLatest} aria-label="下個月" className="grid h-10 w-10 place-items-center text-caramel disabled:opacity-25"><ChevronRight size={22} /></button>
      </div>

      <div className={`divide-y divide-line rounded-2xl bg-card px-4 ${loading ? 'opacity-50' : ''}`}>
        <Row label="名字">
          <input value={name} onChange={e => setName(e.target.value)} onBlur={blurName} maxLength={50} placeholder="填一次就會記住"
            className="h-10 w-40 rounded-lg border border-line bg-white/60 px-3 text-right" />
        </Row>
        <Row label="月份"><span className="tnum">{m.y} 年 {m.m0 + 1} 月</span></Row>
        <Row label="時間"><b className="tnum text-lg text-caramel">{ministry ? fmtLong(ministry) : '0 小時'}</b></Row>
        <Row label="聖經學生">
          <div className="flex items-center gap-1">
            <button onClick={() => changeStudies(studies - 1)} aria-label="減少聖經學生" className="grid h-10 w-10 place-items-center rounded-lg text-caramel active:bg-beige/50"><Minus size={18} /></button>
            <b className="tnum w-8 text-center text-lg">{studies}</b>
            <button onClick={() => changeStudies(studies + 1)} aria-label="增加聖經學生" className="grid h-10 w-10 place-items-center rounded-lg text-caramel active:bg-beige/50"><Plus size={18} /></button>
          </div>
        </Row>
        <Row label="備註"><span className="text-sm text-sage-deep">{note}</span></Row>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">時間只算這個月已完成的傳道，規劃的不算；折抵時數放在備註。</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={toggleSent} className={`flex h-12 items-center justify-center gap-1.5 rounded-xl font-medium ${report?.sent_at ? 'bg-sage-soft text-sage-deep' : 'border border-line'}`}>
          {report?.sent_at ? <><Check size={17} />已交</> : '標記為已交'}
        </button>
        <button onClick={copy} className="h-12 rounded-xl bg-sage-deep font-bold text-white">複製報告</button>
      </div>
      <pre className="mt-3 select-all whitespace-pre-wrap font-sans rounded-xl border border-dashed border-line p-3 text-sm leading-relaxed text-muted">{text}</pre>
    </Sheet>
  )
}
