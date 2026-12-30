import { useEffect, useMemo, useState } from 'react'
import { Calendar } from '../components/Calendar'
import { EntrySheet } from '../components/EntrySheet'
import { DurationInput } from '../components/DurationInput'
import { CategoryPicker } from '../components/CategoryPicker'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Settings, Plus, Pencil, Check } from '../components/icons'
import { useEntries, sumByDate } from '../hooks/useEntries'
import { calendarGrid, fromKey, labelDay, labelDayLong, monthKey, toKey, todayKey } from '../lib/dates'
import { fmtLong, fmtParts } from '../lib/time'
import { CATEGORIES, catLabel, catShort, catStyle, isCredit, isLeave, type Category } from '../lib/categories'
import { createEntry, listEntries, listPendingPlans, listRecent, updateEntry, type Entry } from '../data/entries'
import { PendingPlans } from '../components/PendingPlans'
import { YearGoalPrompt } from '../components/YearGoalPrompt'
import { OverdueVisits } from '../components/OverdueVisits'
import { NotHomeSheet } from '../components/NotHomeSheet'
import { ScheduleSheet } from '../components/ScheduleSheet'
import { RescheduleSheet } from '../components/RescheduleSheet'
import { RouteSheet } from '../components/RouteSheet'
import { NearbyVisits } from '../components/NearbyVisits'
import { listPlaces, updatePlace, type EntryPlace } from '../data/places'
import { parseArea } from '../lib/geo'
import type { Stop } from '../lib/route'
import { CalendarPlus, Navigation } from '../components/icons'
import { updateContact } from '../data/contacts'
import { getReport } from '../data/reports'
import { getBackupStatus } from '../data/backup'
import { listContacts, type Contact } from '../data/contacts'
import { MapPin, BookOpen } from '../components/icons'
import { inVisitList, listStudents, setSkip, setExtra, type Student } from '../data/students'
import { projectedDates } from '../lib/schedule'
import { ReportSheet } from '../components/ReportSheet'
import { FileText } from '../components/icons'
import { useToast } from '../components/Toast'
import { friendlyError } from '../lib/errors'

const sum = (list: Entry[]) => list.reduce((s, e) => s + e.duration_minutes, 0)

function Tag({ e }: { e: Entry }) {
  const st = catStyle(e.category)
  if (e.planned) return <span className={`shrink-0 rounded border border-dashed px-1.5 text-xs ${st.border} ${st.text}`}>規劃・{catShort(e.category)}</span>
  if (e.category !== 'ministry') return <span className={`shrink-0 rounded px-1.5 text-xs ${st.soft} ${st.text}`}>{catLabel(e.category)}</span>
  return null
}

export function Home({ version, bump, onSettings, onBackup, userId, onOpenContact, onOpenStudent }: { version: number; bump: () => void; onSettings: () => void; onBackup: () => void; userId: string; onOpenContact: (id: string) => void; onOpenStudent: (id: string) => void }) {
  const toast = useToast()
  const today = todayKey()
  const [view, setView] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m0: d.getMonth() } })
  const [selected, setSelected] = useState(today)
  const [sheet, setSheet] = useState<{ open: boolean; editing: Entry | null; confirming?: boolean }>({ open: false, editing: null })
  const [pending, setPending] = useState<Entry[]>([])
  const [notHome, setNotHome] = useState<{ id: string; name: string } | null>(null)
  const [scheduling, setScheduling] = useState<false | 'students' | 'contacts'>(false)
  const [places, setPlaces] = useState<EntryPlace[]>([])
  const [placeId, setPlaceId] = useState('')
  const [moving, setMoving] = useState<Student | null>(null)
  const [quick, setQuick] = useState(0)
  const [quickCat, setQuickCat] = useState<Category>('ministry')
  const [quickBusy, setQuickBusy] = useState(false)
  const [quickId, setQuickId] = useState(() => crypto.randomUUID())
  const [recentOpen, setRecentOpen] = useState(false)
  const [recent, setRecent] = useState<Entry[]>([])
  const [reportOpen, setReportOpen] = useState(false)
  const [reportDue, setReportDue] = useState(false)
  const [backupDue, setBackupDue] = useState('')
  const [contacts, setContacts] = useState<Contact[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const lastMonth = useMemo(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return { y: d.getFullYear(), m0: d.getMonth() } }, [])

  const grid = useMemo(() => calendarGrid(view.y, view.m0), [view])
  const { entries, error } = useEntries(toKey(grid[0]), toKey(grid[41]), version)
  const totals = useMemo(() => sumByDate(entries, 'ministry'), [entries])
  const creditTotals = useMemo(() => sumByDate(entries, 'other'), [entries])
  const leaveTotals = useMemo(() => sumByDate(entries, 'leave'), [entries])
  const plannedTotals = useMemo(() => sumByDate(entries, 'ministry', true), [entries])
  const plannedCreditTotals = useMemo(() => sumByDate(entries, 'other', true), [entries])
  const plannedLeaveTotals = useMemo(() => sumByDate(entries, 'leave', true), [entries])

  const mk = monthKey(view.y, view.m0)
  const monthEntries = entries.filter(e => e.entry_date.startsWith(mk))
  const monthMinistry = monthEntries.filter(e => !e.planned && e.category === 'ministry')
  const monthMin = sum(monthMinistry)
  const activeDays = new Set(monthMinistry.map(e => e.entry_date)).size
  // 本月：已完成的其他服務／休假，和各類別的規劃
  const monthOthers = CATEGORIES.filter(c => c.id !== 'ministry')
    .map(c => ({ ...c, min: sum(monthEntries.filter(e => !e.planned && e.category === c.id)) }))
    .filter(c => c.min > 0)
  const monthPlans = CATEGORIES
    .map(c => ({ ...c, min: sum(monthEntries.filter(e => e.planned && e.category === c.id)) }))
    .filter(c => c.min > 0)

  const dayEntries = entries.filter(e => e.entry_date === selected)
  const dayMin = sum(dayEntries.filter(e => !e.planned && e.category === 'ministry'))
  const dayCredit = sum(dayEntries.filter(e => !e.planned && isCredit(e.category)))
  const dayLeave = sum(dayEntries.filter(e => !e.planned && isLeave(e.category)))
  const dayPlan = sum(dayEntries.filter(e => e.planned))
  const isToday = selected === today
  const isFuture = selected > today

  useEffect(() => { listRecent(8).then(setRecent).catch(() => {}) }, [version])
  useEffect(() => { listPendingPlans(today).then(setPending).catch(() => setPending([])) }, [version, today])

  // 每月 1 日起，上個月有紀錄但還沒標記「已交」，首頁就顯示報告提醒
  useEffect(() => {
    const first = `${monthKey(lastMonth.y, lastMonth.m0)}-01`
    const last = toKey(new Date(lastMonth.y, lastMonth.m0 + 1, 0))
    Promise.all([listEntries(first, last), getReport(first)])
      .then(([list, r]) => setReportDue(list.some(e => !e.planned) && !r?.sent_at))
      .catch(() => {})
  }, [version, lastMonth])

  useEffect(() => {
    listContacts().then(setContacts).catch(() => setContacts([]))
    listStudents().then(setStudents).catch(() => setStudents([]))
    listPlaces().then(setPlaces).catch(() => setPlaces([]))
  }, [version])

  // 月曆點點：黃色＝預計續訪、陶色＝預計上課（固定頻率會自動往後排）
  const gridFrom = toKey(grid[0]), gridTo = toKey(grid[41])
  const byContact = useMemo(() => new Map(students.map(s => [s.contact_id, s])), [students])
  const visitMap = useMemo(() => {
    const m = new Map<string, Contact[]>()
    for (const c of contacts) if (c.status === 'active' && c.next_visit_date && inVisitList(c, byContact.get(c.id))) m.set(c.next_visit_date, [...(m.get(c.next_visit_date) ?? []), c])
    return m
  }, [contacts, byContact])
  // 過了預計日期、還沒有處理的續訪（日期最近的排前面）
  const overdue = useMemo(() => contacts
    .filter(c => c.status === 'active' && !!c.next_visit_date && c.next_visit_date < today && inVisitList(c, byContact.get(c.id)))
    .sort((a, b) => b.next_visit_date!.localeCompare(a.next_visit_date!)), [contacts, byContact, today])
  const studyMap = useMemo(() => {
    const m = new Map<string, Student[]>()
    for (const st of students) for (const k of projectedDates(st, gridFrom, gridTo, today)) m.set(k, [...(m.get(k) ?? []), st])
    return m
  }, [students, gridFrom, gridTo, today])
  const skippedStudents = useMemo(() => students.filter(st => projectedDates(st, selected, selected, today, true).length > 0), [students, selected, today])
  const due = visitMap.get(selected) ?? []
  const dueStudents = studyMap.get(selected) ?? []
  // 當天路線：續訪＋上課；其他持續中的續訪可以順路加進來
  const [routing, setRouting] = useState(false)
  const toStop = (c: Contact, kind: Stop['kind']): Stop => ({ id: c.id, name: c.name, address: c.address, area: c.area, lat: c.lat, lng: c.lng, geo_source: c.geo_source, kind })
  const studyContacts = dueStudents.map(st => contacts.find(c => c.id === st.contact_id)).filter((c): c is Contact => !!c)
  const stops = [...due.map(c => toStop(c, 'visit')), ...studyContacts.map(c => toStop(c, 'study'))]
  // 這天的傳道地點（一天可能有上午、下午兩個，點選要看哪一個）
  const placeOf = (e: Entry) => e.category === 'ministry' ? places.find(p => p.entry_id === e.id) ?? null : null
  const dayPlaces = dayEntries.map(placeOf).filter((p): p is EntryPlace => !!p)
  const dayPlace = dayPlaces.find(p => p.entry_id === placeId) ?? dayPlaces[0] ?? null
  const shortPlace = (t: string) => { const a = parseArea(t); const i = a ? t.indexOf(a) : -1; return i > 0 ? t.slice(i) : t }

  /** 存傳道前要去的人和排好的順序 */
  async function arrange(entryId: string, before_ids: string[], fixed_order: string[]) {
    const patch = (list: EntryPlace[]) => list.map(p => p.entry_id === entryId ? { ...p, before_ids, fixed_order } : p)
    setPlaces(patch)
    try { await updatePlace(entryId, { before_ids, fixed_order }); setPlaces(patch) }
    catch (e) { toast(friendlyError(e), 'error') }
  }
  /** 把一位續訪排到選取的這天 */
  async function scheduleVisit(id: string, note = ''): Promise<boolean> {
    try {
      await updateContact(id, { next_visit_date: selected })
      toast(`已排 ${contacts.find(c => c.id === id)?.name ?? ''} ${labelDay(selected)}${note}續訪`)
      bump()
      return true
    } catch (e) { toast(friendlyError(e), 'error'); return false }
  }
  async function addNearby(c: Contact, when: 'before' | 'after') {
    if (!dayPlace) return
    const ids = dayPlace.before_ids.filter(x => x !== c.id)
    if (when === 'before') ids.push(c.id)
    if (ids.length !== dayPlace.before_ids.length) await arrange(dayPlace.entry_id, ids, dayPlace.fixed_order)
    await scheduleVisit(c.id, when === 'before' ? ' 傳道前' : ' 傳道後')
  }
  const nearby = contacts.filter(c => c.status === 'active' && inVisitList(c, byContact.get(c.id)) && !stops.some(s => s.id === c.id)).map(c => ({ ...toStop(c, 'visit'), next: c.next_visit_date }))

  async function cancelExtra(st: Student) {
    try {
      const next = await setExtra(st, selected, false)
      setStudents(list => list.map(x => x.id === st.id ? { ...x, extra_dates: next } : x))
      toast(`已取消 ${st.contact?.name} 這天的課`)
    } catch (e) { toast(friendlyError(e), 'error') }
  }
  async function cancelVisit(c: Contact) {
    try { await updateContact(c.id, { next_visit_date: null }); toast(`已取消 ${c.name} 這天的續訪`); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  async function toggleSkip(st: Student, skipped: boolean) {
    try {
      const next = await setSkip(st, selected, skipped)
      setStudents(list => list.map(x => x.id === st.id ? { ...x, skip_dates: next } : x))
      toast(skipped ? `${st.contact?.name} 這次請假，之後照原本的節奏排課` : '已恢復這次上課')
    } catch (e) { toast(friendlyError(e), 'error') }
  }

  // 超過 30 天沒備份（從沒備份過就從開始使用那天算），首頁提醒
  useEffect(() => {
    getBackupStatus().then(({ last, since }) => {
      const from = last ?? since
      const days = from ? Math.floor((Date.now() - new Date(from).getTime()) / 864e5) : 0
      setBackupDue(days <= 30 ? '' : last ? `上次備份是 ${labelDay(toKey(new Date(last)))}，已經 ${days} 天了` : `用了 ${days} 天，還沒有備份過`)
    }).catch(() => {})
  }, [version])

  const shift = (n: number) => setView(v => { const d = new Date(v.y, v.m0 + n, 1); return { y: d.getFullYear(), m0: d.getMonth() } })
  const goToday = () => { const d = new Date(); setView({ y: d.getFullYear(), m0: d.getMonth() }); setSelected(today) }
  const onSaved = (date: string) => { const d = fromKey(date); setView({ y: d.getFullYear(), m0: d.getMonth() }); setSelected(date); bump() }
  const selectDay = (k: string) => { setSelected(k); const d = fromKey(k); if (d.getMonth() !== view.m0) setView({ y: d.getFullYear(), m0: d.getMonth() }) }

  async function quickSave() {
    if (!quick || quickBusy) return
    setQuickBusy(true)
    try {
      await createEntry({ id: quickId, entry_date: today, duration_minutes: quick, notes: null, planned: false, category: quickCat })
      toast(`今天已記錄${quickCat === 'ministry' ? '' : catLabel(quickCat)} ${fmtLong(quick)}`)
      setQuick(0); setQuickId(crypto.randomUUID()); onSaved(today)
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setQuickBusy(false) }
  }

  async function markDone(e: Entry) {
    try { await updateEntry(e.id, { planned: false }); toast(`已完成 ${fmtLong(e.duration_minutes)}`); bump() }
    catch (err) { toast(friendlyError(err), 'error') }
  }

  const mp = fmtParts(monthMin)
  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-2xl md:px-8 md:pb-12 lg:max-w-6xl">
      {/* 頂部 */}
      <header className="safe-t flex items-center justify-between pt-4">
        <div>
          <p className="text-[0.7rem] font-medium tracking-wide text-caramel-light">Ministry Journal</p>
          <div className="flex items-center gap-1">
            <button onClick={() => shift(-1)} aria-label="上個月" className="grid h-10 w-9 place-items-center text-caramel"><ChevronLeft size={22} /></button>
            <h1 className="tnum min-w-[7.5rem] text-center text-xl font-bold text-caramel">{view.y} 年 {view.m0 + 1} 月</h1>
            <button onClick={() => shift(1)} aria-label="下個月" className="grid h-10 w-9 place-items-center text-caramel"><ChevronRight size={22} /></button>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={goToday} className="h-9 rounded-full border border-line px-3.5 text-sm font-medium text-sage-deep">今天</button>
          <button onClick={onSettings} data-tour="nav-settings" aria-label="設定" className="grid h-11 w-11 place-items-center text-caramel-light"><Settings size={22} /></button>
        </div>
      </header>

      {error && <p className="mt-3 rounded-xl bg-card p-3 text-sm text-danger">{error}</p>}

      {/* 平板：左邊月曆、右邊當天與本月 */}
      <div className="lg:mt-2 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div>
      {reportDue && (
        <button onClick={() => setReportOpen(true)} className="mt-3 flex w-full items-center gap-3 rounded-xl bg-sage-soft px-4 py-3 text-left">
          <FileText size={20} className="shrink-0 text-sage-deep" />
          <span className="min-w-0 flex-1"><b className="text-sage-deep">{lastMonth.m0 + 1} 月的傳道報告準備好了</b><span className="block text-xs text-muted">點開確認聖經學生數，再複製傳出去</span></span>
          <ChevronRight size={18} className="shrink-0 text-sage-deep" />
        </button>
      )}

      <YearGoalPrompt version={version} onChanged={bump} />

      <PendingPlans plans={pending} onChanged={bump} onEdit={e => setSheet({ open: true, editing: e, confirming: true })} />

      <OverdueVisits contacts={overdue} onOpen={onOpenContact} onChanged={bump} />

      {backupDue && (
        <button onClick={onBackup} data-testid="backup-due" className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 text-left">
          <span className="min-w-0"><b className="block text-caramel">該備份了</b><span className="tnum block text-xs text-muted">{backupDue}</span></span>
          <span className="flex shrink-0 items-center text-sm text-caramel">去備份<ChevronRight size={16} /></span>
        </button>
      )}

      {/* 月曆 */}
      <section className="mt-2" data-tour="calendar">
        <Calendar year={view.y} month0={view.m0} today={today} selected={selected}
          totals={totals} credit={creditTotals} planned={plannedTotals} plannedCredit={plannedCreditTotals} leave={leaveTotals} plannedLeave={plannedLeaveTotals}
          visitDays={new Set(visitMap.keys())} studyDays={new Set(studyMap.keys())} onSelect={selectDay} />
      </section>
      </div>

      <div>

      {/* 選取日期 */}
      <section className="mt-3 rounded-2xl bg-card p-4 md:p-5 lg:mt-2">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-bold">{labelDayLong(selected)}</h2>
          <span className="tnum shrink-0 text-right leading-tight">
            {dayMin > 0 && <b className="font-bold text-sage-deep">{fmtLong(dayMin)}</b>}
            {dayCredit > 0 && <span className="block text-xs text-terracotta">折抵 {fmtLong(dayCredit)}</span>}
            {dayLeave > 0 && <span className="block text-xs text-stone">休假 {fmtLong(dayLeave)}</span>}
            {dayPlan > 0 && <span className="block text-xs text-muted">規劃 {fmtLong(dayPlan)}</span>}
          </span>
        </div>

        {isToday && (
          <div className="mt-3">
            <div className="mb-3" data-tour="category"><CategoryPicker value={quickCat} onChange={setQuickCat} /></div>
            <div data-tour="quick-add">
            <DurationInput value={quick} onChange={setQuick} />
            <button onClick={quickSave} disabled={!quick || quickBusy}
              className={`mt-3 h-12 w-full rounded-xl font-bold text-white disabled:opacity-40 ${catStyle(quickCat).solid}`}>
              {quick ? `記錄今天${quickCat === 'ministry' ? '' : catLabel(quickCat)} ${fmtLong(quick)}` : '選好時間後按這裡記錄'}
            </button>
            </div>
            {isCredit(quickCat) && <p className="mt-2 text-center text-xs text-terracotta">折抵時數會分開統計，不會加進傳道時數</p>}
            {isLeave(quickCat) && <p className="mt-2 text-center text-xs text-stone">休假不會算進傳道或折抵時數</p>}
          </div>
        )}

        {dayEntries.length > 0 && (
          <ul className={`divide-y divide-line ${isToday ? 'mt-4 border-t border-line' : 'mt-2'}`}>
            {dayEntries.map(e => (
              <li key={e.id} className="flex items-center gap-2">
                <button onClick={() => setSheet({ open: true, editing: e })} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 text-left">
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <Tag e={e} />
                      <span className="truncate text-muted">{e.notes || (e.category === 'ministry' ? '傳道' : '')}</span>
                    </span>
                    {placeOf(e) && <span className="mt-0.5 flex items-start gap-1 text-sm text-caramel"><MapPin size={14} className="mt-[3px] shrink-0" /><span className="line-clamp-2">{shortPlace(placeOf(e)!.place)}</span></span>}
                  </span>
                  <span className={`tnum flex shrink-0 items-center gap-2 ${catStyle(e.category).text} ${e.planned ? 'opacity-80' : 'font-semibold'}`}>{fmtLong(e.duration_minutes)}<Pencil size={14} className="text-caramel-light" /></span>
                </button>
                {e.planned && e.entry_date <= today && (
                  <button onClick={() => markDone(e)} className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-sage-deep px-2.5 text-sm font-medium text-white"><Check size={15} />完成</button>
                )}
              </li>
            ))}
          </ul>
        )}

        {(dueStudents.length > 0 || skippedStudents.length > 0) && (
          <div className={`${dayEntries.length || isToday ? 'mt-3 border-t border-line pt-3' : 'mt-3'}`}>
            <p className="mb-1 flex items-center gap-1.5 text-sm text-muted"><i className="inline-block h-[7px] w-[7px] rounded-full bg-terracotta" />預計聖經課程</p>
            {dueStudents.map(st => (
              <div key={st.id} className="flex items-center gap-2">
                <button onClick={() => onOpenStudent(st.id)} className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left">
                  <BookOpen size={16} className="shrink-0 text-terracotta" />
                  <b className="shrink-0">{st.contact?.name}</b>
                  <span className="min-w-0 truncate text-sm text-muted">{st.current_progress}{st.next_session_date !== selected && st.frequency ? `・${st.frequency}` : ''}</span>
                </button>
                {selected >= today && (st.extra_dates ?? []).includes(selected) ? (
                  <button onClick={() => cancelExtra(st)} className="h-9 shrink-0 rounded-lg border border-line px-3 text-sm text-muted">取消</button>
                ) : selected >= today && st.frequency && st.frequency !== '不固定' && (
                  <span className="flex shrink-0 gap-1.5">
                    <button onClick={() => setMoving(st)} className="h-9 rounded-lg border border-line px-2.5 text-sm text-muted">改期</button>
                    <button onClick={() => toggleSkip(st, true)} className="h-9 rounded-lg border border-line px-2.5 text-sm text-muted">請假</button>
                  </span>
                )}
              </div>
            ))}
            {skippedStudents.map(st => (
              <div key={st.id} className="flex items-center gap-2 py-2">
                <BookOpen size={16} className="shrink-0 text-beige" />
                <span className="min-w-0 flex-1 truncate text-muted"><s>{st.contact?.name}</s><span className="ml-2 text-sm">這次不上課</span></span>
                <button onClick={() => toggleSkip(st, false)} className="h-9 shrink-0 px-2 text-sm text-sage-deep">恢復</button>
              </div>
            ))}
          </div>
        )}

        {due.length > 0 && (
          <div className={`${dayEntries.length || isToday || dueStudents.length ? 'mt-3 border-t border-line pt-3' : 'mt-3'}`}>
            <p className="mb-1 flex items-center gap-1.5 text-sm text-muted"><i className="inline-block h-[7px] w-[7px] rounded-full bg-mustard" />預計續訪</p>
            {due.map(c => (
              <div key={c.id} className="flex items-center gap-2">
                <button onClick={() => onOpenContact(c.id)} className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left">
                  <MapPin size={16} className="shrink-0 text-mustard" />
                  <span className="min-w-0">
                    <b className="block truncate">{c.name}</b>
                    <span className="tnum block truncate text-xs text-muted">{dayPlace && <span className="text-caramel">{dayPlace.before_ids.includes(c.id) ? '傳道前' : '傳道後'}・</span>}{c.area ? `${c.area}・` : ''}{c.last_visit_date ? `上次 ${labelDay(c.last_visit_date)}${c.last_not_home ? '（不在家）' : ''}` : c.first_contact_date ? `第一次 ${labelDay(c.first_contact_date)}` : '還沒有拜訪紀錄'}</span>
                  </span>
                </button>
                {selected <= today ? (
                  <button onClick={() => setNotHome({ id: c.id, name: c.name })} className="h-9 shrink-0 rounded-lg border border-line px-3 text-sm text-stone">不在家</button>
                ) : (
                  <button onClick={() => cancelVisit(c)} className="h-9 shrink-0 rounded-lg border border-line px-3 text-sm text-muted">取消</button>
                )}
              </div>
            ))}
          </div>
        )}

        {selected >= today && dayPlaces.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3" aria-label="選擇傳道地點">
            {dayPlaces.map(p => (
              <button key={p.entry_id} onClick={() => setPlaceId(p.entry_id)} className={`h-9 max-w-full truncate rounded-full border px-3 text-sm ${p === dayPlace ? 'border-sage-deep bg-sage-deep text-white' : 'border-line text-muted'}`}>{shortPlace(p.place)}</button>
            ))}
          </div>
        )}
        {/* 在這天之前就已經排好要去的人，不重複推薦（「看全部」裡還是看得到） */}
        {selected >= today && dayPlace && (
          <NearbyVisits place={dayPlace} contacts={contacts.filter(c => nearby.some(n => n.id === c.id) && !(c.next_visit_date && c.next_visit_date >= today && c.next_visit_date < selected))} onOpen={onOpenContact} onAdd={addNearby} onMore={() => setScheduling('contacts')} />
        )}

        {selected >= today && (stops.length > 0 || dayPlace) && (
          <button onClick={() => setRouting(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-sage-deep text-sm font-bold text-sage-deep">
            <Navigation size={16} />{isToday ? '排今天的路線' : '排這天的路線'}
          </button>
        )}

        {!isToday ? (
          <>
            {dayEntries.length === 0 && <p className="mt-2 text-sm text-muted">{isFuture ? '可以先排好這天的時間。' : '這天還沒有紀錄。'}</p>}
            <button onClick={() => setSheet({ open: true, editing: null })}
              className={`mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl font-bold ${isFuture ? 'border border-dashed border-sage-deep text-sage-deep' : 'bg-sage-deep text-white'}`}>
              <Plus size={18} /> {isFuture ? '新增規劃' : dayEntries.length ? '追加一筆紀錄' : '新增紀錄'}
            </button>
          </>
        ) : (
          <button onClick={() => setSheet({ open: true, editing: null })} className="mt-2 h-10 w-full text-sm text-sage-deep">加上備註、傳道地點再記錄</button>
        )}
        {selected >= today && (
          <button onClick={() => setScheduling('students')} data-tour="schedule" className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-sm text-caramel">
            <CalendarPlus size={16} />排續訪／聖經課程
          </button>
        )}
      </section>

      {/* 本月 */}
      <section className="mt-6 px-1" data-tour="month">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-medium tracking-wide text-caramel-light">本月傳道 This month</p>
            <p className="tnum mt-1 text-3xl font-bold text-sage-deep">{mp.h}<span className="mx-1 text-base font-medium">小時</span>{mp.m}<span className="ml-1 text-base font-medium">分</span></p>
          </div>
          <p className="tnum pb-1 text-muted">{activeDays} 天有紀錄</p>
        </div>
        {(monthOthers.length > 0 || monthPlans.length > 0) && (
          <div className="tnum mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
            {monthOthers.map(c => <span key={c.id} className={catStyle(c.id).text}>{c.label} {fmtLong(c.min)}</span>)}
            {monthPlans.map(c => <span key={'p' + c.id} className={`${catStyle(c.id).text} opacity-75`}>規劃{c.short} {fmtLong(c.min)}</span>)}
          </div>
        )}
      </section>

      {/* 最近紀錄 */}
      <section className="mt-6 border-t border-line pt-2">
        <button onClick={() => setRecentOpen(o => !o)} className="flex h-11 w-full items-center justify-between px-1 text-sm text-muted">
          最近紀錄 {recentOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {recentOpen && (
          <ul className="divide-y divide-line">
            {recent.length === 0 && <li className="px-1 py-3 text-sm text-muted">還沒有紀錄</li>}
            {recent.map(e => (
              <li key={e.id}>
                <button onClick={() => setSheet({ open: true, editing: e })} className="flex w-full items-center justify-between gap-3 px-1 py-3 text-left">
                  <span className="flex min-w-0 items-center gap-2"><span className="tnum shrink-0">{labelDay(e.entry_date)}</span><Tag e={e} /><span className="truncate text-sm text-muted">{e.notes}</span></span>
                  <span className={`tnum shrink-0 font-semibold ${catStyle(e.category).text}`}>{fmtLong(e.duration_minutes)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      </div>

      <RescheduleSheet student={moving} from={selected} onClose={() => setMoving(null)} onSaved={bump} />
      <RouteSheet open={routing} title={`${isToday ? '今天' : labelDay(selected)}的路線`} live={isToday} dayLabel={labelDay(selected)} place={dayPlace} stops={stops} others={nearby} onClose={() => setRouting(false)}
        onSchedule={id => scheduleVisit(id)} onArrange={(b, f) => { if (dayPlace) void arrange(dayPlace.entry_id, b, f) }} />
      <ScheduleSheet open={scheduling !== false} first={scheduling || 'students'} place={dayPlace} date={selected} students={students} contacts={contacts} onClose={() => setScheduling(false)} onSaved={bump} />
      <NotHomeSheet contact={notHome} date={selected} onClose={() => setNotHome(null)} onSaved={bump} />
      <ReportSheet open={reportOpen} initial={lastMonth} userId={userId} onClose={() => setReportOpen(false)} onChanged={bump} />
      <EntrySheet open={sheet.open} date={selected} editing={sheet.editing} confirming={sheet.confirming}
        onClose={() => setSheet({ open: false, editing: null })} onSaved={onSaved} onRefresh={bump} />
    </div>
  )
}
