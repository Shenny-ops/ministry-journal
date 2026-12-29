import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { Field, OptionalDate, inputCls, areaCls } from './Field'
import { Stars } from './Stars'
import { VisitFields, emptyVisit, type VisitDraft } from './VisitFields'
import { createContact, createVisit, updateContact, geocodeContact, STATUS, type Contact, type ContactStatus } from '../data/contacts'
import { parseArea, getPosition, type LatLng } from '../lib/geo'
import { LocateFixed, Check } from './icons'
import { geocodeAllowed, reverseGeocode } from '../lib/geocode'
import { todayKey } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

/** managed：這位由「聖經學生」管理，狀態和下次探訪不在這裡設定 */
export function ContactSheet({ open, editing, managed = false, onClose, onSaved }: { open: boolean; editing: Contact | null; managed?: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const toast = useToast()
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [area, setArea] = useState('')
  const [areaTouched, setAreaTouched] = useState(false)
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<ContactStatus>('active')
  const [first, setFirst] = useState('')
  const [next, setNext] = useState('')
  const [interest, setInterest] = useState(0)
  const [visit, setVisit] = useState<VisitDraft>(emptyVisit)
  const [visitId, setVisitId] = useState('')
  const [busy, setBusy] = useState(false)
  const [here, setHere] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (!open) return
    setId(editing?.id ?? crypto.randomUUID())
    setName(editing?.name ?? ''); setAddress(editing?.address ?? ''); setArea(editing?.area ?? '')
    setAreaTouched(!!editing?.area); setPhone(editing?.phone ?? ''); setNotes(editing?.notes ?? '')
    setStatus(editing?.status ?? 'active'); setFirst(editing?.first_contact_date ?? (editing ? '' : todayKey()))
    setNext(editing?.next_visit_date ?? ''); setHere(null); setInterest(editing?.interest ?? 0); setVisit(emptyVisit); setVisitId(crypto.randomUUID())
  }, [open, editing])

  function onAddress(v: string) {
    setAddress(v)
    if (!areaTouched) setArea(parseArea(v))
  }

  async function locate() {
    setLocating(true)
    try {
      const p = await getPosition()
      setHere(p)
      // 地址還沒填：用目前位置帶入大概的地址（只傳座標給 OpenStreetMap）
      if (!address.trim()) {
        const a = await reverseGeocode(p.lat, p.lng).catch(() => null)
        if (a) { onAddress(a); toast('已記下位置，並帶入大概的地址，請補上門牌號碼') } else toast('已記下目前位置')
      } else toast('已記下目前位置')
    } catch (e) { toast((e as Error).message, 'error') }
    finally { setLocating(false) }
  }

  async function save() {
    if (!name.trim() || busy) return
    setBusy(true)
    const input = {
      name: name.trim(), address: address.trim() || null, area: area.trim() || null, phone: phone.trim() || null,
      notes: notes.trim() || null, status, interest, first_contact_date: first || null, next_visit_date: next || null,
    }
    try {
      const addrChanged = !editing || (editing.address ?? '') !== (input.address ?? '')
      // 地址改了：原本用地址估算的位置要重算；GPS 記下的位置保留
      const gps = here ? { lat: here.lat, lng: here.lng, geo_source: 'gps' as const } : null
      if (editing) await updateContact(editing.id, gps ? { ...input, ...gps } : addrChanged && editing.geo_source === 'address' ? { ...input, lat: null, lng: null, geo_source: null } : input)
      else {
        await createContact(id, gps ? { ...input, ...gps } : input)
        // 第一次拜訪的內容存成第一筆探訪紀錄
        if (Object.values(visit).some(x => x.trim())) {
          await createVisit(visitId, id, {
            visit_date: first || todayKey(), discussion: visit.discussion.trim() || null, scripture: visit.scripture.trim() || null,
            reaction: visit.reaction.trim() || null, follow_up_plan: visit.plan.trim() || null, qualities: visit.qualities.trim() || null,
          })
        }
      }
      if (!gps && input.address && addrChanged && geocodeAllowed() && editing?.geo_source !== 'gps') {
        geocodeContact(editing?.id ?? id, input.address).then(ok => { if (ok) onSaved(editing?.id ?? id) }).catch(() => {})
      }
      toast(editing ? '已更新' : '已新增續訪')
      onSaved(editing?.id ?? id); onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  return (
    <Sheet open={open} onClose={onClose} title={managed ? '編輯基本資料' : editing ? '編輯續訪對象' : '新增續訪'}>
      <div className="space-y-3">
        <Field label="姓名或稱呼"><input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="例如：王太太、早餐店老闆" className={inputCls} /></Field>
        <Field label="地址"><input value={address} onChange={e => onAddress(e.target.value)} maxLength={200} placeholder="例如：桃園市中壢區環北路 50 號" className={inputCls} /></Field>
        <button type="button" onClick={here ? () => setHere(null) : locate} disabled={locating}
          className={`-mt-1 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm ${here ? 'bg-sage-soft font-medium text-sage-deep' : 'border border-dashed border-sage-deep text-sage-deep'}`}>
          {here ? <><Check size={16} />已記下這裡的位置・按這裡取消</> : <><LocateFixed size={16} />{locating ? '定位中…' : '記下這裡的位置（在門口按）'}</>}
        </button>
        <Field label="地區" hint="會從地址自動帶入，可以改">
          <input value={area} onChange={e => { setArea(e.target.value); setAreaTouched(true) }} maxLength={30} placeholder="例如：中壢區" className={inputCls} />
        </Field>
        <Field label="電話或聯絡方式（選填）"><input value={phone} onChange={e => setPhone(e.target.value)} maxLength={60} inputMode="tel" className={inputCls} /></Field>
        <Field as="div" label="第一次拜訪"><OptionalDate value={first} max={todayKey()} onChange={setFirst} label="第一次拜訪" /></Field>
        {!managed && <Field as="div" label="下次預計探訪" hint={next ? '' : '沒有要排可以空著'}><OptionalDate value={next} onChange={setNext} label="下次預計探訪" /></Field>}
        <div>
          <span className="mb-1 flex items-baseline justify-between text-sm text-muted">興趣程度<span className="text-xs">再點同一顆星可以清除</span></span>
          <div className="-ml-2"><Stars value={interest} onChange={setInterest} /></div>
        </div>
        {managed ? (
          <p className="rounded-xl bg-card p-3 text-sm text-muted">這位在「聖經學生」管理，課程狀態和下次上課請到學生頁設定。</p>
        ) : <Field as="div" label="狀態">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-card p-1">
            {STATUS.map(s => (
              <button type="button" key={s.id} onClick={() => setStatus(s.id)}
                className={`h-10 rounded-lg text-sm font-medium ${status === s.id ? 'bg-sage-deep text-white' : 'text-muted'}`}>{s.label}</button>
            ))}
          </div>
        </Field>}
        {!editing && (
          <div className="space-y-3 rounded-2xl border border-line p-3">
            <p className="font-bold text-caramel">第一次拜訪的紀錄<span className="ml-2 text-xs font-normal text-muted">會存成第一筆探訪紀錄</span></p>
            <VisitFields value={visit} onChange={setVisit} />
          </div>
        )}
        <Field label="備註"><textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="例如：週六下午在家、喜歡談家庭" className={areaCls} /></Field>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
        <button onClick={save} disabled={!name.trim() || busy} className="h-12 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '儲存'}</button>
      </div>
    </Sheet>
  )
}
