import { useEffect, useState } from 'react'
import { Sheet, Confirm } from './Sheet'
import { DurationInput } from './DurationInput'
import { CategoryPicker } from './CategoryPicker'
import { isCredit, isLeave, type Category } from '../lib/categories'
import { Trash2 } from './icons'
import { todayKey } from '../lib/dates'
import { createEntry, updateEntry, deleteEntry, type Entry } from '../data/entries'
import { isMissingTable, listPlaces, locatePlace, removePlace, savePlace, shareGeo, type EntryPlace, type PlaceGeo } from '../data/places'
import { PlaceField } from './PlaceField'
import type { LatLng } from '../lib/geo'
import { friendlyError } from '../lib/errors'
import { useToast } from './Toast'

interface Props {
  open: boolean
  date: string
  editing: Entry | null
  /** 從「待確認」打開：預設改成已完成 */
  confirming?: boolean
  onClose: () => void
  onSaved: (date: string) => void
  /** 存檔後才查到位置時，重新整理畫面 */
  onRefresh?: () => void
}

export function EntrySheet({ open, date, editing, confirming, onClose, onSaved, onRefresh }: Props) {
  const toast = useToast()
  const [d, setD] = useState(date)
  const [min, setMin] = useState(0)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [draftId, setDraftId] = useState('')
  const [planned, setPlanned] = useState(false)
  const [cat, setCat] = useState<Category>('ministry')

  const [place, setPlace] = useState('')
  const [here, setHere] = useState<LatLng | null>(null)
  const [places, setPlaces] = useState<EntryPlace[]>([])
  const [placeOff, setPlaceOff] = useState(false)
  const oldPlace = editing ? places.find(p => p.entry_id === editing.id) ?? null : null

  useEffect(() => {
    if (!open) return
    setPlace(''); setHere(null); setPlaces([]); setPlaceOff(false)
    let alive = true
    listPlaces()
      .then(ps => {
        if (!alive) return
        setPlaces(ps)
        const mine = editing && ps.find(p => p.entry_id === editing.id)
        if (mine) setPlace(v => v || mine.place)
      })
      .catch(e => { if (alive && isMissingTable(e)) setPlaceOff(true) })
    return () => { alive = false }
  }, [open, editing])

  /** 地點存在另一張表；回傳要不要在背景查位置 */
  async function storePlace(entryId: string): Promise<string | null> {
    if (placeOff) return null
    const text = cat === 'ministry' ? place.trim() : ''
    if (!text) { if (oldPlace) await removePlace(entryId); return null }
    if (here) {
      const geo: PlaceGeo = { lat: here.lat, lng: here.lng, geo_source: 'gps' }
      await savePlace(entryId, text, geo); await shareGeo(text, geo)
      return null
    }
    if (oldPlace?.place === text) return oldPlace.lat == null ? text : null
    // 以前去過同一個地點：沿用記下的位置
    const known = places.find(p => p.place === text && p.lat != null)
    await savePlace(entryId, text, known ? { lat: known.lat, lng: known.lng, geo_source: known.geo_source } : { lat: null, lng: null, geo_source: null })
    return known ? null : text
  }

  useEffect(() => {
    if (!open) return
    setD(editing?.entry_date ?? date)
    setMin(editing?.duration_minutes ?? 0)
    setNotes(editing?.notes ?? '')
    setPlanned(confirming ? false : editing?.planned ?? (date > todayKey()))
    setCat(editing?.category ?? 'ministry')
    setDraftId(crypto.randomUUID())
  }, [open, editing, date, confirming])

  const today = todayKey()
  const future = d > today
  const isPlanned = future || planned
  const invalid = min <= 0

  async function save() {
    if (invalid || busy) return
    setBusy(true)
    try {
      const payload = { entry_date: d, duration_minutes: min, notes: notes.trim() || null, planned: isPlanned, category: cat }
      if (editing) await updateEntry(editing.id, payload)
      else await createEntry({ id: draftId, ...payload })
      let lookup: string | null = null
      try { lookup = await storePlace(editing?.id ?? draftId) }
      catch (e) { toast(`時間已存好，但傳道地點沒存到：${friendlyError(e)}`, 'error'); onSaved(d); onClose(); return }
      if (lookup) {
        const text = lookup
        locatePlace(text).then(ok => { if (ok) onRefresh?.(); else toast('地點存好了，但查不到位置。填完整地址，或到現場按「記下這裡的位置」，才能比較距離', 'error') }).catch(() => {})
      }
      toast(confirming && !isPlanned ? '已完成' : editing ? '已更新' : isPlanned ? '已加入規劃' : '已記錄')
      onSaved(d)
      onClose()
    } catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!editing) return
    setBusy(true)
    try { await deleteEntry(editing.id); toast('已刪除'); onSaved(editing.entry_date); setConfirm(false); onClose() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy(false) }
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={confirming ? '確認實際時間' : editing ? '編輯紀錄' : future ? '規劃時間' : '新增時間'}>
        <div className="mb-3"><CategoryPicker value={cat} onChange={setCat} /></div>
        {isCredit(cat) && <p className="-mt-1 mb-3 text-xs text-terracotta">折抵時數會分開統計，不會加進傳道時數。</p>}
        {isLeave(cat) && <p className="-mt-1 mb-3 text-xs text-stone">休假不會算進傳道或折抵時數，只是記下來。</p>}
        <label className="mb-3 flex items-center justify-between gap-3">
          <span className="text-sm text-muted">日期</span>
          <input type="date" value={d} onChange={e => setD(e.target.value)}
            className="h-11 rounded-xl border border-line bg-white/60 px-3" />
        </label>
        <DurationInput value={min} onChange={setMin} />
        <textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} rows={2}
          placeholder={cat === 'ministry' ? '備註（選填），例如：上午挨家挨戶' : cat === 'other' ? '備註（選填），例如：伯特利、建築工程、大會志工' : '備註（選填），例如：出國、生病'}
          className="mt-3 w-full rounded-xl border border-line bg-white/60 p-3 placeholder:text-muted/70" />
        {cat === 'ministry' && <PlaceField value={place} onChange={v => { setPlace(v); setHere(null) }} here={here} onHere={setHere} recent={[...new Set(places.map(p => p.place))]} disabled={placeOff} />}
        <label className={`mt-3 flex items-center gap-2.5 text-sm ${future ? 'text-muted' : ''}`}>
          <input type="checkbox" checked={isPlanned} disabled={future} onChange={e => setPlanned(e.target.checked)} className="h-5 w-5 accent-[#6F7761]" />
          {future ? '未來的日期會存成「規劃」，日子到了按完成才算進時數' : '這是規劃（還沒去，不算進時數）'}
        </label>
        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
          <button onClick={onClose} className="h-12 rounded-xl bg-card font-medium">取消</button>
          <button onClick={save} disabled={invalid || busy}
            className="h-12 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-40">{busy ? '儲存中…' : '儲存'}</button>
        </div>
        {editing && (
          <button onClick={() => setConfirm(true)} className="mx-auto mt-3 flex h-11 items-center gap-1.5 px-3 text-sm text-danger">
            <Trash2 size={16} /> 刪除這筆紀錄
          </button>
        )}
      </Sheet>
      <Confirm open={confirm} text="確定要刪除這筆紀錄嗎？刪除後無法復原。" okLabel="刪除" onOk={remove} onCancel={() => setConfirm(false)} />
    </>
  )
}
