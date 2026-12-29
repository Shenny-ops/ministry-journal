import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Search, BookOpen, MapPin } from '../components/icons'
import { StudentSheet } from '../components/StudentSheet'
import { SessionSheet } from '../components/SessionSheet'
import { Confirm } from '../components/Sheet'
import { inVisitList, moveBackToVisits, deleteStudent, setSkip, setExtra, updateStudent, listSessions, listStudents, studentStatusLabel, STUDENT_STATUS, type Session, type Student, type StudentStatus } from '../data/students'
import { fromKey, labelDay, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from '../components/Toast'
import { RescheduleSheet } from '../components/RescheduleSheet'
import { nextExpected, isRegular, upcoming } from '../lib/schedule'

function nextText(k: string | null, today: string): { text: string; tone: string } {
  if (!k) return { text: '還沒排下次', tone: 'text-muted' }
  const diff = Math.round((fromKey(k).getTime() - fromKey(today).getTime()) / 864e5)
  if (diff === 0) return { text: `今天・${labelDay(k)}`, tone: 'font-bold text-sage-deep' }
  if (diff < 0) return { text: `${labelDay(k)}・已過 ${-diff} 天`, tone: 'font-medium text-caramel' }
  return { text: labelDay(k), tone: diff <= 7 ? 'text-sage-deep' : 'text-ink' }
}

interface Props {
  version: number
  bump: () => void
  openId: string | null
  setOpenId: (id: string | null) => void
  onOpenContact: (id: string) => void
}

export function Students({ version, bump, openId, setOpenId, onOpenContact }: Props) {
  const today = todayKey()
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<StudentStatus | 'all'>('active')
  const [sheet, setSheet] = useState<{ open: boolean; editing: Student | null }>({ open: false, editing: null })

  useEffect(() => {
    setLoading(true)
    listStudents().then(s => { setStudents(s); setError(null) }).catch(e => setError(friendlyError(e))).finally(() => setLoading(false))
  }, [version])

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return students
      .filter(s => (status === 'all' || s.status === status) &&
        (!kw || [s.contact?.name, s.study_material, s.current_progress, s.notes, s.contact?.area].some(v => v?.toLowerCase().includes(kw))))
      .sort((a, b) => (nextExpected(a, today) ?? '9999').localeCompare(nextExpected(b, today) ?? '9999') || (a.contact?.name ?? '').localeCompare(b.contact?.name ?? '', 'zh-Hant'))
  }, [students, q, status, today])

  const open = students.find(s => s.id === openId)
  if (openId && open) return <Detail student={open} onBack={() => setOpenId(null)} bump={bump} onOpenContact={onOpenContact} />

  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-5xl md:px-8 md:pb-12">
      <header className="safe-t flex items-end justify-between pt-4">
        <div>
          <p className="text-[0.7rem] font-medium tracking-wide text-caramel-light">Bible students</p>
          <h1 className="text-xl font-bold text-caramel">聖經學生 <span className="tnum text-base font-medium text-muted">{students.filter(s => s.status === 'active').length} 位進行中</span></h1>
        </div>
        <button onClick={() => setSheet({ open: true, editing: null })} data-tour="add-student" className="flex h-10 items-center gap-1 rounded-full bg-sage-deep px-4 text-sm font-bold text-white"><Plus size={17} />新增</button>
      </header>

      <div className="relative mt-4">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋姓名、教材、進度" className="h-11 w-full rounded-xl border border-line bg-white/60 pr-3 pl-10" />
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-card p-1 text-sm">
        {[...STUDENT_STATUS, { id: 'all' as const, label: '全部' }].map(s => (
          <button key={s.id} onClick={() => setStatus(s.id)} className={`h-9 rounded-lg font-medium ${status === s.id ? 'bg-paper text-caramel shadow-sm' : 'text-muted'}`}>{s.label}</button>
        ))}
      </div>

      {error && <p className="mt-3 rounded-xl bg-card p-3 text-sm text-danger">{error}</p>}

      <ul className="mt-3 divide-y divide-line md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0">
        {list.map(s => {
          const n = nextText(nextExpected(s, today), today)
          return (
            <li key={s.id} className="md:border-b md:border-line">
              <button onClick={() => setOpenId(s.id)} className="w-full py-3.5 text-left">
                <div className="flex items-baseline justify-between gap-3">
                  <b className="min-w-0 truncate text-[1.05rem]">{s.contact?.name ?? '（未命名）'}</b>
                  {s.status !== 'active' && <span className="shrink-0 rounded bg-card px-1.5 text-xs text-muted">{s.contact && inVisitList(s.contact, s) ? '已轉回續訪' : studentStatusLabel(s.status)}</span>}
                </div>
                {(s.study_material || s.current_progress) && (
                  <p className="mt-0.5 truncate text-sm text-muted">{s.study_material}{s.study_material && s.current_progress && '・'}<span className="text-caramel-light">{s.current_progress}</span></p>
                )}
                <div className="tnum mt-1 flex justify-between gap-2 text-sm">
                  {s.status !== 'ended' && <span className={n.tone}>下次 {n.text}</span>}
                  {s.last_session_date && <span className="shrink-0 text-muted">上次 {labelDay(s.last_session_date)}</span>}
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      {!loading && list.length === 0 && (
        <div className="mt-8 text-center text-muted">
          <BookOpen size={28} className="mx-auto mb-2 text-beige" />
          <p className="whitespace-pre-line leading-relaxed">{students.length ? '沒有符合的學生' : '還沒有聖經學生。\n可以按「新增」，或在續訪頁按「轉成聖經學生」。'}</p>
        </div>
      )}

      <StudentSheet open={sheet.open} fromContact={null} editing={null} onClose={() => setSheet({ open: false, editing: null })} onSaved={id => { bump(); setOpenId(id) }} />
    </div>
  )
}

function Detail({ student: s, onBack, bump, onOpenContact }: { student: Student; onBack: () => void; bump: () => void; onOpenContact: (id: string) => void }) {
  const toast = useToast()
  const today = todayKey()
  const [sessions, setSessions] = useState<Session[]>([])
  const [ver, setVer] = useState(0)
  const [ssheet, setSsheet] = useState<{ open: boolean; editing: Session | null }>({ open: false, editing: null })
  const [edit, setEdit] = useState(false)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => { listSessions(s.id).then(setSessions).catch(e => toast(friendlyError(e), 'error')) }, [s.id, ver, toast])
  const refresh = () => { setVer(v => v + 1); bump() }
  const exp = nextExpected(s, today)
  const n = nextText(exp, today)

  const [skips, setSkips] = useState<string[]>(s.skip_dates ?? [])
  const [extras, setExtras] = useState<string[]>(s.extra_dates ?? [])
  useEffect(() => setSkips(s.skip_dates ?? []), [s.skip_dates])
  useEffect(() => setExtras(s.extra_dates ?? []), [s.extra_dates])
  const next4 = upcoming({ ...s, skip_dates: skips, extra_dates: extras }, today, 6)
  const [moving, setMoving] = useState<string | null>(null)
  async function cancelExtra(date: string) {
    try { setExtras(await setExtra({ ...s, extra_dates: extras, skip_dates: skips }, date, false)); bump(); toast('已取消這天的課') }
    catch (e) { toast(friendlyError(e), 'error') }
  }
  async function toggle(date: string, skipped: boolean) {
    try { setSkips(await setSkip({ ...s, skip_dates: skips }, date, skipped)); bump(); toast(skipped ? '這次請假，之後照原本的節奏排課' : '已恢復這次上課') }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  async function clearNext() {
    try {
      await updateStudent(s.id, { next_session_date: null })
      toast(isRegular(s.frequency) ? `已清除，之後會依「${s.frequency}」從上次上課自動排` : '已清除下次上課日期')
      bump()
    } catch (e) { toast(friendlyError(e), 'error') }
  }

  // 已經轉回續訪（課程已結束，但人在續訪名單裡）
  const back = !!s.contact && inVisitList(s.contact, s)
  const [confirmBack, setConfirmBack] = useState(false)
  async function toVisits() {
    setConfirmBack(false)
    try { await moveBackToVisits(s); toast(`${s.contact?.name} 已轉回續訪`); bump(); onOpenContact(s.contact_id) }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  async function remove() {
    try { await deleteStudent(s.id); toast('已刪除學生資料，姓名、地址和探訪紀錄仍在續訪'); setConfirm(false); onBack(); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  const Row = ({ label, value }: { label: string; value: string | null | undefined }) => value
    ? <div className="flex justify-between gap-3 py-3"><span className="shrink-0 text-muted">{label}</span><span className="text-right">{value}</span></div> : null

  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-2xl md:px-8 md:pb-12">
      <header className="safe-t flex items-center justify-between pt-4">
        <button onClick={onBack} className="-ml-2 flex h-11 items-center gap-0.5 pr-3 text-caramel"><ChevronLeft size={24} />聖經學生</button>
        <button onClick={() => setEdit(true)} className="flex h-10 items-center gap-1 px-2 text-sm text-sage-deep"><Pencil size={15} />編輯</button>
      </header>
      <div className="mt-1 flex items-center gap-2">
        <h1 className="text-2xl font-bold text-caramel">{s.contact?.name}</h1>
        <span className={`rounded px-2 py-0.5 text-xs ${s.status === 'active' ? 'bg-sage-soft text-sage-deep' : 'bg-card text-muted'}`}>{back ? '已結束・已轉回續訪' : studentStatusLabel(s.status)}</span>
      </div>

      <button onClick={() => onOpenContact(s.contact_id)} className="mt-3 flex w-full items-center gap-2 rounded-xl border border-line px-4 py-3 text-left text-sm">
        <MapPin size={17} className="shrink-0 text-caramel-light" />
        <span className="min-w-0 flex-1 truncate">{s.contact?.address || '地址、電話與探訪紀錄'}</span>
        <span className="shrink-0 text-sage-deep">{back ? '目前在續訪' : '基本資料'}</span><ChevronRight size={16} className="shrink-0 text-sage-deep" />
      </button>

      {s.status !== 'active' && !back && (
        <button onClick={() => setConfirmBack(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-mustard text-sm font-medium text-[#8A6A22]">
          <MapPin size={16} />轉回續訪，繼續拜訪他
        </button>
      )}

      <section className="mt-3 divide-y divide-line">
        {s.status !== 'ended' && <div className="flex items-center justify-between gap-3 py-3"><span className="text-muted">下次上課</span>
          <span className="flex items-center gap-2">
            <span className="text-right"><span className={`tnum ${n.tone}`}>{n.text}</span>{exp && exp !== s.next_session_date && isRegular(s.frequency) && <span className="block text-xs text-muted">依{s.frequency}自動排</span>}</span>
            {s.next_session_date && <button onClick={clearNext} className="h-8 shrink-0 rounded-lg border border-line px-2 text-xs text-muted">清除</button>}
          </span>
        </div>}
        <Row label="目前進度" value={s.current_progress} />
        <Row label="教材" value={s.study_material} />
        <Row label="上課頻率" value={s.frequency} />
        <Row label="開始日期" value={labelDay(s.start_date)} />
        {s.notes && <div className="py-3"><p className="text-sm text-muted">備註</p><p className="mt-1 whitespace-pre-line">{s.notes}</p></div>}
      </section>

      {next4.length > 0 && (
        <section className="mt-5">
          <h2 className="font-bold">接下來的上課 <span className="text-sm font-normal text-muted">{s.frequency}</span></h2>
          <ul className="mt-2 divide-y divide-line rounded-2xl bg-card px-4">
            {next4.map(u => (
              <li key={u.date} className="flex items-center justify-between gap-3 py-2.5">
                <span className={`tnum flex items-center gap-2 ${u.skipped ? 'text-muted' : ''}`}>
                  <i className={`inline-block h-[7px] w-[7px] rounded-full ${u.skipped ? 'bg-beige' : 'bg-terracotta'}`} />
                  {u.skipped ? <><s>{labelDay(u.date)}</s><span className="text-sm">不上課</span></> : <>{labelDay(u.date)}{u.extra && <span className="rounded bg-terracotta-soft px-1.5 text-xs text-terracotta">自己排的</span>}</>}
                </span>
                {u.extra && !u.skipped
                  ? <button onClick={() => cancelExtra(u.date)} className="h-9 rounded-lg border border-line px-3 text-sm text-muted">取消</button>
                  : <span className="flex gap-1.5">
                      {!u.skipped && isRegular(s.frequency) && <button onClick={() => setMoving(u.date)} className="h-9 rounded-lg border border-line px-3 text-sm text-muted">改期</button>}
                      <button onClick={() => toggle(u.date, !u.skipped)} className={`h-9 rounded-lg px-3 text-sm ${u.skipped ? 'text-sage-deep' : 'border border-line text-muted'}`}>{u.skipped ? '取消請假' : '請假'}</button>
                    </span>}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted">請假只會跳過那一次；改期可以選只改這次或之後都改。時間不固定的話，可以在首頁月曆點某一天，按「排續訪／聖經課程」自己排。</p>
        </section>
      )}

      <section className="mt-5">
        <h2 className="font-bold">課程紀錄 <span className="tnum text-sm font-normal text-muted">{sessions.length} 次</span></h2>
        <button onClick={() => setSsheet({ open: true, editing: null })} className="mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-sage-deep font-bold text-white"><Plus size={18} />新增課程紀錄</button>
        <ol className="mt-4 space-y-3">
          {sessions.map(x => (
            <li key={x.id}>
              <button onClick={() => setSsheet({ open: true, editing: x })} className="w-full rounded-2xl border border-line p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <b className="tnum text-caramel">{labelDay(x.session_date)}</b>
                  <span className="flex items-center gap-2 text-sm">{x.progress && <span className="rounded bg-sage-soft px-1.5 text-sage-deep">{x.progress}</span>}<Pencil size={14} className="text-caramel-light" /></span>
                </div>
                {x.content && <p className="mt-1.5 whitespace-pre-line">{x.content}</p>}
                {x.material && x.material !== s.study_material && <p className="mt-1 text-sm"><span className="text-muted">教材　</span>{x.material}</p>}
                {x.notes && <p className="mt-1 text-sm text-muted">{x.notes}</p>}
              </button>
            </li>
          ))}
        </ol>
        {sessions.length === 0 && <p className="mt-3 text-center text-sm text-muted">還沒有課程紀錄</p>}
      </section>

      {s.status === 'active' && (
        <button onClick={() => setConfirmBack(true)} className="mx-auto mt-8 flex h-11 items-center gap-1.5 px-3 text-sm text-[#8A6A22]"><MapPin size={16} />結束課程，轉回續訪</button>
      )}
      <button onClick={() => setConfirm(true)} className={`mx-auto flex h-11 items-center gap-1.5 px-3 text-sm text-danger ${s.status === 'active' ? 'mt-1' : 'mt-8'}`}><Trash2 size={16} />刪除學生資料</button>

      <RescheduleSheet student={moving ? { ...s, skip_dates: skips, extra_dates: extras } : null} from={moving ?? today} onClose={() => setMoving(null)} onSaved={() => bump()} />
      <SessionSheet open={ssheet.open} student={s} editing={ssheet.editing} onClose={() => setSsheet({ open: false, editing: null })} onSaved={refresh} />
      <StudentSheet open={edit} fromContact={null} editing={s} onClose={() => setEdit(false)} onSaved={() => bump()} />
      <Confirm open={confirmBack} text={`要把「${s.contact?.name}」轉回續訪嗎？\n${s.status === 'ended' ? '' : '課程會標成「已結束」，'}他會回到續訪名單；${sessions.length ? `${sessions.length} 次課程紀錄` : '學生資料'}都會保留。`} okLabel="轉回續訪" tone="ok" onOk={toVisits} onCancel={() => setConfirmBack(false)} />
      <Confirm open={confirm}
        text={`確定要刪除 ${s.contact?.name} 的學生資料嗎？${sessions.length ? `${sessions.length} 筆課程紀錄會一起刪除。` : ''}\n\n姓名、地址和探訪紀錄會保留在續訪。如果只是停止上課，可以改成「已結束」。`}
        okLabel="刪除" onOk={remove} onCancel={() => setConfirm(false)} />
    </div>
  )
}
