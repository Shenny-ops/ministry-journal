import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, Plus, Pencil, Trash2, MapPin, Navigation, Phone, Search, LocateFixed } from '../components/icons'
import { ContactSheet } from '../components/ContactSheet'
import { VisitSheet } from '../components/VisitSheet'
import { Confirm } from '../components/Sheet'
import { deleteContact, geocodeContact, listContacts, splitQualities, listVisits, statusLabel, updateContact, STATUS, type Contact, type ContactStatus, type Visit } from '../data/contacts'
import { distance, fmtDistance, getPosition, mapLinks, type LatLng } from '../lib/geo'
import { allowGeocode, wait } from '../lib/geocode'
import { fromKey, labelDay, todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from '../components/Toast'
import { Stars } from '../components/Stars'
import { Qualities } from '../components/Qualities'
import { PrepGuide } from '../components/PrepGuide'
import { NotHomeSheet } from '../components/NotHomeSheet'
import { DoorClosed } from '../components/icons'
import { StudentSheet } from '../components/StudentSheet'
import { getStudentByContact, inVisitList, listStudents, resumeStudy, studentStatusLabel, type Student } from '../data/students'
import { BookOpen } from '../components/icons'

type Sort = 'next' | 'interest' | 'near' | 'name'

/** 上次拜訪：日期＋幾天前 */
function lastLabel(k: string | null | undefined, today: string): string {
  if (!k) return '還沒有拜訪紀錄'
  const diff = Math.round((fromKey(today).getTime() - fromKey(k).getTime()) / 864e5)
  return `${labelDay(k)}・${diff === 0 ? '今天' : diff === 1 ? '昨天' : `${diff} 天前`}`
}

function nextLabel(k: string | null, today: string): { text: string; tone: string } {
  if (!k) return { text: '還沒排下次', tone: 'text-muted' }
  const diff = Math.round((fromKey(k).getTime() - fromKey(today).getTime()) / 864e5)
  if (diff === 0) return { text: `今天・${labelDay(k)}`, tone: 'font-bold text-sage-deep' }
  if (diff < 0) return { text: `${labelDay(k)}・已過 ${-diff} 天`, tone: 'font-medium text-caramel' }
  if (diff <= 7) return { text: `${labelDay(k)}・${diff} 天後`, tone: 'text-sage-deep' }
  return { text: labelDay(k), tone: 'text-ink' }
}

export function ReturnVisits({ version, bump, openId, setOpenId, onOpenStudent }: { version: number; bump: () => void; openId: string | null; setOpenId: (id: string | null) => void; onOpenStudent: (id: string) => void }) {
  const toast = useToast()
  const today = todayKey()
  const [everyone, setEveryone] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [area, setArea] = useState<string | null>(null)
  const [status, setStatus] = useState<ContactStatus | 'all'>('active')
  const [sort, setSort] = useState<Sort>('next')
  const [here, setHere] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)
  const [sheet, setSheet] = useState<{ open: boolean; editing: Contact | null }>({ open: false, editing: null })
  const [students, setStudents] = useState<Student[]>([])

  useEffect(() => {
    setLoading(true)
    Promise.all([listContacts(), listStudents()])
      .then(([c, st]) => { setEveryone(c); setStudents(st); setError(null) })
      .catch(e => setError(friendlyError(e))).finally(() => setLoading(false))
  }, [version])
  // 轉成聖經學生的人不在續訪名單裡，只在「聖經學生」管理（按「轉回續訪」才會回來）
  const contacts = useMemo(() => {
    const by = new Map(students.map(s => [s.contact_id, s]))
    return everyone.filter(c => inVisitList(c, by.get(c.id)))
  }, [everyone, students])
  const visible = (c: Contact) => status === 'all' || c.status === status

  const areas = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of contacts) if (c.area && visible(c)) m.set(c.area, (m.get(c.area) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [contacts, status])

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase()
    const out = contacts.filter(c =>
      visible(c) && (!area || c.area === area) &&
      (!kw || [c.name, c.address, c.area, c.notes, c.phone].some(v => v?.toLowerCase().includes(kw))))
    const dist = (c: Contact) => here && c.lat != null && c.lng != null ? distance(here, { lat: c.lat, lng: c.lng }) : Infinity
    if (sort === 'near') out.sort((a, b) => dist(a) - dist(b))
    else if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))
    else if (sort === 'interest') out.sort((a, b) => (b.interest ?? 0) - (a.interest ?? 0) || (a.next_visit_date ?? '9999').localeCompare(b.next_visit_date ?? '9999'))
    else out.sort((a, b) => (a.next_visit_date ?? '9999').localeCompare(b.next_visit_date ?? '9999'))
    return out.map(c => ({ c, d: dist(c) }))
  }, [contacts, q, area, status, sort, here])

  const [geo, setGeo] = useState<{ done: number; total: number; fail: number } | null>(null)
  const needGeo = contacts.filter(c => c.address && c.lat == null && (c.status === 'active' || c.status === 'paused'))
  async function estimateAll() {
    allowGeocode()
    const todo = needGeo
    let fail = 0
    setGeo({ done: 0, total: todo.length, fail: 0 })
    for (let i = 0; i < todo.length; i++) {
      try { if (!(await geocodeContact(todo[i].id, todo[i].address!))) fail++ }
      catch (e) { toast(e instanceof Error ? e.message : '查詢失敗', 'error'); fail += todo.length - i; break }
      setGeo({ done: i + 1, total: todo.length, fail })
      if (i < todo.length - 1) await wait(1100) // OpenStreetMap 規定每秒最多一次
    }
    setGeo(null); bump()
    toast(fail ? `完成，有 ${fail} 個地址查不到，可以在門口按「記下這裡的位置」` : '已用地址估算所有位置')
  }

  async function chooseNear() {
    setSort('near')
    if (here) return
    setLocating(true)
    try { setHere(await getPosition()) } catch (e) { toast((e as Error).message, 'error'); setSort('next') }
    finally { setLocating(false) }
  }

  const open = everyone.find(c => c.id === openId)
  if (openId && open) return <Detail contact={open} onBack={() => setOpenId(null)} bump={bump} onEdit={() => setSheet({ open: true, editing: open })} sheet={sheet} setSheet={setSheet} onOpenStudent={onOpenStudent} />

  const withPos = contacts.filter(c => c.lat != null).length
  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-5xl md:px-8 md:pb-12">
      <header className="safe-t flex items-end justify-between pt-4">
        <div>
          <p className="text-[0.7rem] font-medium tracking-wide text-caramel-light">Return visits</p>
          <h1 className="text-xl font-bold text-caramel">續訪 <span className="tnum text-base font-medium text-muted">{contacts.filter(c => c.status === 'active').length} 位持續中</span></h1>
        </div>
        <button onClick={() => setSheet({ open: true, editing: null })} data-tour="add-visit" className="flex h-10 items-center gap-1 rounded-full bg-sage-deep px-4 text-sm font-bold text-white"><Plus size={17} />新增</button>
      </header>

      <PrepGuide />

      {/* 搜尋 */}
      <div className="relative mt-4">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋姓名、地址、地區、備註" className="h-11 w-full rounded-xl border border-line bg-white/60 pr-3 pl-10" />
      </div>

      {/* 狀態 */}
      <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-card p-1 text-sm">
        {[...STATUS, { id: 'all' as const, label: '全部' }].map(s => (
          <button key={s.id} onClick={() => { setStatus(s.id); setArea(null) }} className={`h-9 rounded-lg font-medium ${status === s.id ? 'bg-paper text-caramel shadow-sm' : 'text-muted'}`}>{s.label}</button>
        ))}
      </div>

      {/* 地區 */}
      {areas.length > 0 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          <button onClick={() => setArea(null)} className={`h-9 shrink-0 rounded-full border px-3.5 text-sm ${!area ? 'border-sage-deep bg-sage-deep text-white' : 'border-line text-muted'}`}>所有地區</button>
          {areas.map(([a, n]) => (
            <button key={a} onClick={() => setArea(area === a ? null : a)} className={`tnum h-9 shrink-0 rounded-full border px-3.5 text-sm ${area === a ? 'border-sage-deep bg-sage-deep text-white' : 'border-line'}`}>{a} <span className={area === a ? 'text-white/80' : 'text-muted'}>{n}</span></button>
          ))}
        </div>
      )}

      {/* 排序 */}
      <div className="-mx-4 mt-3 flex items-center gap-1 overflow-x-auto px-4 text-sm" data-tour="visit-sort">
        <span className="mr-1 shrink-0 text-muted">排序</span>
        {([['next', '下次探訪'], ['interest', '感興趣'], ['near', '離我最近'], ['name', '姓名']] as [Sort, string][]).map(([k, l]) => (
          <button key={k} onClick={() => k === 'near' ? chooseNear() : setSort(k)}
            className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-3 ${sort === k ? 'bg-sage-soft font-bold text-sage-deep' : 'text-muted'}`}>
            {k === 'near' && <LocateFixed size={14} />}{k === 'near' && locating ? '定位中…' : l}
          </button>
        ))}
      </div>
      {sort === 'near' && here && needGeo.length > 0 && (
        <div className="mt-2 rounded-xl bg-card p-3 text-sm">
          {geo ? (
            <>
              <p className="tnum">用地址估算位置中… {geo.done}/{geo.total}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper"><div className="h-full bg-sage-deep" style={{ width: `${(geo.done / geo.total) * 100}%` }} /></div>
            </>
          ) : (
            <>
              <p><b>{needGeo.length} 位</b>還沒有位置，所以排在最後。</p>
              <button onClick={estimateAll} className="mt-2 h-10 w-full rounded-lg bg-sage-deep font-bold text-white">用地址估算位置</button>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">會把地址（不含姓名）傳給 OpenStreetMap 換算座標，大約每秒一筆。之後新增的地址會自動換算。</p>
            </>
          )}
        </div>
      )}
      {sort === 'near' && here && needGeo.length === 0 && withPos < contacts.length && (
        <p className="mt-1 text-xs text-muted">沒有地址的續訪排在最後。</p>
      )}

      {error && <p className="mt-3 rounded-xl bg-card p-3 text-sm text-danger">{error}</p>}

      <ul className="mt-3 divide-y divide-line md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0">
        {list.map(({ c, d }) => {
          const n = nextLabel(c.next_visit_date, today)
          return (
            <li key={c.id} className="md:border-b md:border-line">
              <button onClick={() => setOpenId(c.id)} className="w-full py-3.5 text-left">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><b className="min-w-0 truncate text-[1.05rem]">{c.name}</b>{c.interest > 0 && <Stars value={c.interest} size={13} />}<Qualities list={c.qualities} max={3} size="xs" /></span>
                  {sort === 'near' && Number.isFinite(d) ? <span className="tnum shrink-0 text-sm font-medium text-sage-deep">{c.geo_source === 'address' ? '約 ' : ''}{fmtDistance(d)}</span>
                    : c.status !== 'active' ? <span className="shrink-0 rounded bg-card px-1.5 text-xs text-muted">{statusLabel(c.status)}</span> : null}
                </div>
                {(c.area || c.address) && <p className="mt-0.5 truncate text-sm text-muted">{c.area && <span className="text-caramel-light">{c.area}・</span>}{c.address}</p>}
                <div className="tnum mt-1.5 grid grid-cols-2 gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="block text-xs text-muted">{c.last_visit_date || !c.first_contact_date ? '上次拜訪' : '第一次拜訪'}</span>
                    <span className={c.last_visit_date || c.first_contact_date ? 'text-ink' : 'text-muted'}>{lastLabel(c.last_visit_date ?? c.first_contact_date, today)}</span>
                    {c.last_not_home && <span className="block text-xs text-stone">不在家</span>}
                  </span>
                  <span className="min-w-0"><span className="block text-xs text-muted">下次探訪</span><span className={n.tone}>{n.text}</span></span>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      {everyone.length > contacts.length && (
        <p className="mt-2 text-center text-xs text-muted">另有 {everyone.length - contacts.length} 位在「聖經學生」分頁管理</p>
      )}
      {!loading && list.length === 0 && (
        <div className="mt-8 text-center text-muted">
          <MapPin size={28} className="mx-auto mb-2 text-beige" />
          <p>{contacts.length ? '沒有符合的續訪' : '還沒有續訪對象，按右上角「新增」開始'}</p>
        </div>
      )}

      <ContactSheet open={sheet.open} editing={sheet.editing} onClose={() => setSheet({ open: false, editing: null })} onSaved={id => { bump(); if (!sheet.editing) setOpenId(id) }} />
    </div>
  )
}

function Detail({ contact: c, onBack, bump, onEdit, sheet, setSheet, onOpenStudent }: {
  contact: Contact; onBack: () => void; bump: () => void; onEdit: () => void
  sheet: { open: boolean; editing: Contact | null }; setSheet: (s: { open: boolean; editing: Contact | null }) => void
  onOpenStudent: (id: string) => void
}) {
  const toast = useToast()
  const today = todayKey()
  const [visits, setVisits] = useState<Visit[]>([])
  const [vsheet, setVsheet] = useState<{ open: boolean; editing: Visit | null }>({ open: false, editing: null })
  const [confirm, setConfirm] = useState<'' | 'delete' | 'pos' | 'clear' | 'resume'>('')
  const [locating, setLocating] = useState(false)
  const [ver, setVer] = useState(0)

  const [student, setStudent] = useState<Student | null | undefined>(undefined)
  const [convert, setConvert] = useState(false)
  const [notHome, setNotHome] = useState(false)
  useEffect(() => { listVisits(c.id).then(setVisits).catch(e => toast(friendlyError(e), 'error')) }, [c.id, ver, toast])
  useEffect(() => { getStudentByContact(c.id).then(setStudent).catch(() => setStudent(null)) }, [c.id, ver])
  // 由「聖經學生」管理的人：這一頁只當作他的地址和探訪紀錄，狀態與下次探訪不在這裡設定
  const managed = !!student && !inVisitList(c, student)
  async function resume() {
    if (!student) return
    setConfirm('')
    try { await resumeStudy(student); toast(`${c.name} 已回到聖經學生`); bump(); onOpenStudent(student.id) }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  const pos = c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null
  // 用地址估算的座標只到路段，導航時直接給地址比較準
  const links = mapLinks(c.address, c.geo_source === 'address' && c.address ? null : pos)
  const n = nextLabel(c.next_visit_date, today)
  const refresh = () => { setVer(v => v + 1); bump() }

  async function savePos() {
    setConfirm(''); setLocating(true)
    try { const p = await getPosition(); await updateContact(c.id, { lat: p.lat, lng: p.lng, geo_source: 'gps' }); toast('已記下位置'); bump() }
    catch (e) { toast(e instanceof Error && /定位|位置/.test(e.message) ? e.message : friendlyError(e), 'error') }
    finally { setLocating(false) }
  }
  async function clearNext() {
    try { await updateContact(c.id, { next_visit_date: null }); toast('已清除下次探訪日期'); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  async function setInterest(v: number) {
    try { await updateContact(c.id, { interest: v }); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  async function clearPos() {
    setConfirm('')
    try { await updateContact(c.id, { lat: null, lng: null, geo_source: null }); toast('已清除位置'); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }
  async function useAddress() {
    if (!c.address) return
    setLocating(true)
    try {
      allowGeocode()
      if (await geocodeContact(c.id, c.address)) { toast('已改用地址估算位置'); bump() }
      else toast('這個地址查不到位置，可以在門口按「記下這裡的位置」', 'error')
    } catch (e) { toast(e instanceof Error ? e.message : friendlyError(e), 'error') }
    finally { setLocating(false) }
  }

  async function remove() {
    try { await deleteContact(c.id); toast('已刪除'); setConfirm(''); onBack(); bump() }
    catch (e) { toast(friendlyError(e), 'error') }
  }

  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-2xl md:px-8 md:pb-12">
      <header className="safe-t flex items-center justify-between pt-4">
        <button onClick={() => managed && student ? onOpenStudent(student.id) : onBack()} className="-ml-2 flex h-11 items-center gap-0.5 pr-3 text-caramel"><ChevronLeft size={24} />{managed ? '聖經學生' : '續訪'}</button>
        <button onClick={onEdit} className="flex h-10 items-center gap-1 px-2 text-sm text-sage-deep"><Pencil size={15} />編輯</button>
      </header>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold text-caramel">{c.name}</h1>
        {student !== undefined && (managed && student
          ? <span className={`rounded px-2 py-0.5 text-xs ${student.status === 'active' ? 'bg-sage-soft text-sage-deep' : 'bg-card text-muted'}`}>聖經學生・{studentStatusLabel(student.status)}</span>
          : <span className={`rounded px-2 py-0.5 text-xs ${c.status === 'active' ? 'bg-sage-soft text-sage-deep' : 'bg-card text-muted'}`}>{statusLabel(c.status)}</span>)}
        <Qualities list={[...new Set(visits.flatMap(v => splitQualities(v.qualities)))]} />
      </div>
      {c.area && <p className="mt-0.5 text-sm text-caramel-light">{c.area}</p>}
      <div className="-ml-2 mt-1 flex items-center gap-1">
        <Stars value={c.interest ?? 0} onChange={setInterest} size={26} />
        <span className="text-xs text-muted">{c.interest ? '興趣程度' : '點星星標記興趣程度'}</span>
      </div>

      {student === null && (
        <button onClick={() => setConvert(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-sage-deep text-sm font-medium text-sage-deep">
          <BookOpen size={16} />開始聖經課程・轉成聖經學生
        </button>
      )}
      {student && !managed && (
        <button onClick={() => setConfirm('resume')} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-sage-deep text-sm font-medium text-sage-deep">
          <BookOpen size={16} />重新開始聖經課程
        </button>
      )}
      {student && (
        <button onClick={() => onOpenStudent(student.id)} className="mt-3 flex w-full items-center gap-2 rounded-xl bg-sage-soft px-4 py-3 text-left text-sm">
          <BookOpen size={17} className="shrink-0 text-sage-deep" />
          <span className="flex-1 text-sage-deep"><b>{managed ? '聖經學生' : '上過聖經課程'}</b>{student.current_progress && `・${student.current_progress}`}</span>
          <span className="shrink-0 text-sage-deep">課程紀錄 ›</span>
        </button>
      )}

      {/* 地址與導航 */}
      {(c.address || pos) && (
        <section className="mt-4 rounded-2xl bg-card p-4">
          {c.address && <p className="flex gap-2"><MapPin size={18} className="mt-0.5 shrink-0 text-caramel-light" />{c.address}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={links.google} target="_blank" rel="noopener" className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-sage-deep text-sm font-bold text-white"><Navigation size={16} />Google 地圖</a>
            <a href={links.apple} target="_blank" rel="noopener" className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-sage-deep text-sm font-bold text-sage-deep"><Navigation size={16} />Apple 地圖</a>
          </div>
          <button onClick={() => setConfirm('pos')} disabled={locating} className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 text-sm text-muted">
            <LocateFixed size={15} />{locating ? '定位中…' : c.geo_source === 'gps' ? '已記下位置・重新記錄' : c.geo_source === 'address' ? '目前用地址估算・在門口按這裡會更準' : '記下這裡的位置（在對方家門口按）'}
          </button>
          {pos && (
            <div className="flex justify-center gap-4 text-xs">
              <button onClick={() => setConfirm('clear')} className="h-9 px-2 text-muted underline decoration-dotted underline-offset-4">清除位置</button>
              {c.address && c.geo_source === 'gps' && (
                <button onClick={useAddress} disabled={locating} className="h-9 px-2 text-muted underline decoration-dotted underline-offset-4">改用地址估算</button>
              )}
            </div>
          )}
        </section>
      )}

      <section className="mt-4 divide-y divide-line">
        <div className="flex justify-between gap-3 py-3"><span className="text-muted">上次拜訪</span><span className="tnum text-right">{visits[0] ? lastLabel(visits[0].visit_date, today) : c.first_contact_date ? `${lastLabel(c.first_contact_date, today)}（第一次）` : '還沒有拜訪紀錄'}{visits[0]?.not_home && <span className="block text-xs text-stone">不在家</span>}</span></div>
        {!managed && <div className="flex items-center justify-between gap-3 py-3"><span className="text-muted">下次探訪</span>
          <span className="flex items-center gap-2"><span className={`tnum ${n.tone}`}>{n.text}</span>
            {c.next_visit_date && <button onClick={clearNext} className="h-8 rounded-lg border border-line px-2 text-xs text-muted">清除</button>}
          </span>
        </div>}
        {c.phone && (
          <div className="flex items-center justify-between gap-3 py-3"><span className="text-muted">聯絡方式</span>
            <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1.5 text-sage-deep"><Phone size={15} />{c.phone}</a></div>
        )}
        {c.first_contact_date && <div className="flex justify-between gap-3 py-3"><span className="text-muted">第一次拜訪</span><span className="tnum">{labelDay(c.first_contact_date)}</span></div>}
        {c.notes && <div className="py-3"><p className="text-sm text-muted">備註</p><p className="mt-1 whitespace-pre-line">{c.notes}</p></div>}
      </section>

      {/* 探訪紀錄 */}
      <section className="mt-5">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">探訪紀錄 <span className="tnum text-sm font-normal text-muted">{visits.filter(v => !v.not_home).length} 次{visits.some(v => v.not_home) && `・不在家 ${visits.filter(v => v.not_home).length} 次`}</span></h2>
        </div>
        <div className={`mt-3 grid gap-2 ${managed ? '' : 'grid-cols-[2fr_1fr]'}`}>
          <button onClick={() => setVsheet({ open: true, editing: null })} className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-sage-deep font-bold text-white"><Plus size={18} />新增探訪紀錄</button>
          {!managed && <button onClick={() => setNotHome(true)} className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-stone/60 font-medium text-stone"><DoorClosed size={17} />不在家</button>}
        </div>
        <ol className="mt-4 space-y-3">
          {visits.map(v => (
            <li key={v.id}>
              <button onClick={() => setVsheet({ open: true, editing: v })} className={`w-full rounded-2xl border p-4 text-left ${v.not_home ? 'border-dashed border-stone/50 bg-stone-soft/40' : 'border-line'}`}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2"><b className={`tnum ${v.not_home ? 'text-stone' : 'text-caramel'}`}>{labelDay(v.visit_date)}</b>{v.not_home && <span className="flex items-center gap-1 rounded bg-stone-soft px-1.5 text-xs text-stone"><DoorClosed size={12} />不在家</span>}</span>
                  <Pencil size={14} className="text-caramel-light" />
                </div>
                {v.discussion && <p className="mt-1.5 whitespace-pre-line">{v.discussion}</p>}
                {v.scripture && <p className="mt-1.5 text-sm"><span className="text-muted">經文　</span>{v.scripture}</p>}
                {v.reaction && <p className="mt-1 text-sm"><span className="text-muted">反應　</span>{v.reaction}</p>}
                {v.qualities && <p className="mt-1 text-sm"><span className="text-[#8A6A22]">特質　</span>{v.qualities}</p>}
                {v.follow_up_plan && <p className="mt-1 text-sm"><span className="text-muted">{v.not_home ? '備註　' : '下次　'}</span>{v.follow_up_plan}</p>}
              </button>
            </li>
          ))}
        </ol>
        {visits.length === 0 && <p className="mt-3 text-center text-sm text-muted">還沒有探訪紀錄</p>}
      </section>

      {!managed && <button onClick={() => setConfirm('delete')} className="mx-auto mt-8 flex h-11 items-center gap-1.5 px-3 text-sm text-danger"><Trash2 size={16} />刪除這位續訪</button>}

      <VisitSheet open={vsheet.open} contactId={c.id} currentNext={c.next_visit_date} managed={managed} editing={vsheet.editing} onClose={() => setVsheet({ open: false, editing: null })} onSaved={refresh} />
      <ContactSheet open={sheet.open} editing={sheet.editing} managed={managed} onClose={() => setSheet({ open: false, editing: null })} onSaved={() => bump()} />
      <NotHomeSheet contact={notHome ? { id: c.id, name: c.name } : null} onClose={() => setNotHome(false)} onSaved={refresh} />
      <StudentSheet open={convert} fromContact={{ id: c.id, name: c.name }} editing={null} onClose={() => setConvert(false)} onSaved={id => { setVer(v => v + 1); bump(); onOpenStudent(id) }} />
      <Confirm open={confirm === 'delete'} text={`確定要刪除「${c.name}」嗎？${visits.length ? `${visits.length} 筆探訪紀錄也會一起刪除，` : ''}刪除後無法復原。\n\n如果只是不再拜訪，可以改成「已結束」保留紀錄。${student ? '\n\n這位有聖經課程紀錄，要先到學生頁刪除學生資料才能刪除。' : ''}`} okLabel="刪除" onOk={remove} onCancel={() => setConfirm('')} />
      <Confirm open={confirm === 'resume'} text={`要讓「${c.name}」重新開始聖經課程嗎？\n他會從續訪移回「聖經學生」，之前的課程紀錄都還在。`} okLabel="重新開始" tone="ok" onOk={resume} onCancel={() => setConfirm('')} />
      <Confirm open={confirm === 'clear'} text="要清除這位續訪記下的位置嗎？地址不會被刪掉，之後可以重新記錄。" okLabel="清除" onOk={clearPos} onCancel={() => setConfirm('')} />
      <Confirm open={confirm === 'pos'} text={c.geo_source === 'gps' ? '要用你現在的位置取代原本記下的位置嗎？' : `要把你現在的位置記成「${c.name}」家的位置嗎？\n請在對方家門口再按。`} okLabel="記下位置" tone="ok" onOk={savePos} onCancel={() => setConfirm('')} />
    </div>
  )
}
