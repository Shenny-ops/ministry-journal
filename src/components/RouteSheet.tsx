import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, LocateFixed, MapPin, Navigation, Plus, X } from './icons'
import { Sheet } from './Sheet'
import { distance, fmtDistance, getPosition, type LatLng } from '../lib/geo'
import { labelDay } from '../lib/dates'
import { BROWSER_STOPS, MAX_STOPS, MAX_URL, nearness, orderStops, posOf, routeUrl, type Stop } from '../lib/route'
import { placeArea, placePos, type EntryPlace } from '../data/places'

/** 名單上省略縣市，路名才不會被切掉 */
const short = (a: string) => a.replace(/^\s*(?:\d{3,6}\s*)?(?:台灣|臺灣)?.{2}[縣市](?=.{1,3}[區鄉鎮市])/, '')
const where = (s: Stop) => (s.address && short(s.address)) || s.area || '已記下位置'
const usable = (s: Stop) => !!s.address || !!posOf(s)
type When = 'before' | 'after'
export type RouteCandidate = Stop & { next: string | null }

/** 導航按鈕；超過 4 站時另外給分段連結（手機瀏覽器一次最多 4 站） */
function NavLinks({ points, origin, label, solid = true }: { points: Stop[]; origin?: Stop | null; label: string; solid?: boolean }) {
  if (!points.length) return null
  const url = routeUrl(points, origin)
  const tooLong = url.length > MAX_URL
  const parts: Stop[][] = []
  if (points.length > BROWSER_STOPS) for (let i = 0; i < points.length; i += BROWSER_STOPS) parts.push(points.slice(i, i + BROWSER_STOPS))
  return (
    <>
      {!tooLong && <a href={url} target="_blank" rel="noopener" className={`mt-2 flex h-12 items-center justify-center gap-1.5 rounded-xl font-bold ${solid ? 'bg-sage-deep text-white' : 'border border-sage-deep text-sage-deep'}`}><Navigation size={18} />{label}</a>}
      {parts.length > 0 && (
        <div className="mt-2 text-center text-xs leading-relaxed text-muted">
          {tooLong ? '這條路線太長，請分段開：' : `手機沒裝 Google 地圖 App 的話，一次最多 ${BROWSER_STOPS} 站，請分段開：`}
          <span className="mt-1 flex flex-wrap justify-center gap-2">
            {parts.map((g, i) => <a key={i} href={routeUrl(g, i === 0 ? origin : null)} target="_blank" rel="noopener" className="tnum rounded-lg border border-line px-3 py-2 text-sm text-sage-deep">第 {i * BROWSER_STOPS + 1}{g.length > 1 ? `–${i * BROWSER_STOPS + g.length}` : ''} 站</a>)}
          </span>
        </div>
      )}
    </>
  )
}

/**
 * 當天的路線。
 * 有傳道地點：分成「傳道前」（目前位置 → 續訪 → 傳道地點）和「傳道後」（傳道地點 → 續訪）。
 * 沒有傳道地點：從目前位置出發的一條路線。
 */
export function RouteSheet({ open, title, live, dayLabel, stops, others, place, onClose, onSchedule, onArrange }: {
  open: boolean; title: string
  /** 今天：從目前位置導航；未來的日子：傳道後從傳道地點開始看 */
  live: boolean
  dayLabel: string; stops: Stop[]; others: RouteCandidate[]; place: EntryPlace | null; onClose: () => void
  /** 把其他續訪排到這天；成功回傳 true */
  onSchedule: (id: string) => Promise<boolean>
  onArrange: (beforeIds: string[], fixedOrder: string[]) => void
}) {
  const [before, setBefore] = useState<Stop[]>([])
  const [after, setAfter] = useState<Stop[]>([])
  const [here, setHere] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)
  const [failed, setFailed] = useState(false)
  const [manual, setManual] = useState(false)
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState('')
  const manualRef = useRef(false)
  manualRef.current = manual

  const spot = placePos(place)
  const placeStop: Stop | null = place ? { id: 'place', name: place.place, address: place.place, area: placeArea(place) || null, lat: place.lat, lng: place.lng, geo_source: place.geo_source, kind: 'place' } : null
  const maxBefore = MAX_STOPS - 1
  const sortBefore = (l: Stop[], from = here) => orderStops(l, from, spot)
  const sortAfter = (l: Stop[], from = here) => orderStops(l, place ? spot : from)

  useEffect(() => {
    if (!open) return
    setAll(false); setFailed(false); setHere(null)
    const first = new Set(place?.before_ids ?? []), order = place?.fixed_order ?? []
    const day = stops.filter(usable)
    const a = place ? day.filter(s => first.has(s.id)).slice(0, maxBefore) : []
    const b = day.filter(s => !a.includes(s)).slice(0, MAX_STOPS)
    const rank = (s: Stop) => { const i = order.indexOf(s.id); return i < 0 ? order.length : i }
    const fixed = order.length > 0
    setManual(fixed)
    setBefore(fixed ? a.sort((x, y) => rank(x) - rank(y)) : sortBefore(a, null))
    setAfter(fixed ? b.sort((x, y) => rank(x) - rank(y)) : sortAfter(b, null))
  }, [open])

  // 只有會從目前位置出發時才問定位
  const needHere = open && (!place || before.length > 0)
  useEffect(() => {
    if (!needHere) return
    let alive = true
    setLocating(true); setFailed(false)
    getPosition()
      .then(p => {
        if (!alive) return
        setHere(p)
        if (manualRef.current) return
        if (place) setBefore(l => sortBefore(l, p)); else setAfter(l => sortAfter(l, p))
      })
      .catch(() => { if (alive) setFailed(true) })
      .finally(() => { if (alive) setLocating(false) })
    return () => { alive = false }
  }, [needHere])

  /** 更新畫面並存起來（有傳道地點才存） */
  function apply(a: Stop[], b: Stop[], fixed = manual) {
    const x = fixed ? a : sortBefore(a), y = fixed ? b : sortAfter(b)
    setBefore(x); setAfter(y); setManual(fixed)
    if (place) onArrange(x.map(s => s.id), fixed ? [...x, ...y].map(s => s.id) : [])
  }
  function move(when: When, i: number, by: number) {
    const l = [...(when === 'before' ? before : after)];
    [l[i], l[i + by]] = [l[i + by], l[i]]
    if (when === 'before') apply(l, after, true); else apply(before, l, true)
  }
  const drop = (id: string) => apply(before.filter(s => s.id !== id), after.filter(s => s.id !== id))
  const put = (s: Stop, when: When) => {
    const a = before.filter(x => x.id !== s.id), b = after.filter(x => x.id !== s.id)
    if (when === 'before') apply([...a, s], b); else apply(a, [...b, s])
  }
  async function add(s: Stop, when: When) {
    if (!stops.some(x => x.id === s.id)) {
      setBusy(s.id)
      const ok = await onSchedule(s.id)
      setBusy('')
      if (!ok) return
    }
    put({ id: s.id, name: s.name, address: s.address, area: s.area, lat: s.lat, lng: s.lng, geo_source: s.geo_source, kind: s.kind }, when)
  }

  const full = { before: before.length >= maxBefore, after: after.length >= MAX_STOPS }
  const missing = stops.filter(s => !usable(s))
  const chosen = new Set([...before, ...after].map(s => s.id))
  const refs = [spot ?? here, ...(place ? [] : after.map(posOf))].filter((p): p is LatLng => !!p)
  const gap = (s: Stop) => { const p = posOf(s); return p && refs.length ? Math.min(...refs.map(r => distance(r, p))) : Infinity }
  const extra = [
    ...stops.filter(s => usable(s) && !chosen.has(s.id)).map(s => ({ s, next: null as string | null, d: gap(s), same: true })),
    ...others.filter(s => usable(s) && !chosen.has(s.id) && !stops.some(x => x.id === s.id))
      .map(s => ({ s: s as Stop, next: s.next, d: gap(s), same: nearness(spot, placeArea(place), s).same }))
      .sort((a, b) => a.d !== b.d ? (a.d < b.d ? -1 : 1) : Number(b.same) - Number(a.same)),
  ]
  const shown = all ? extra : extra.slice(0, 4)
  const total = before.length + after.length

  const rows = (list: Stop[], when: When, start: LatLng | null, startName: string) => (
    <ol className="divide-y divide-line" aria-label={place ? (when === 'before' ? '傳道前' : '傳道後') : '路線'}>
      {list.map((s, i) => {
        const p = posOf(s), prev = list.slice(0, i).map(posOf).filter((x): x is LatLng => !!x)
        const from = prev.length ? prev[prev.length - 1] : start
        const other: When = when === 'before' ? 'after' : 'before'
        return (
          <li key={s.id} className="flex items-center gap-2 py-2.5">
            <span className={`tnum grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white ${s.kind === 'study' ? 'bg-terracotta' : 'bg-sage-deep'}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <b className="block truncate">{s.name}{s.kind === 'study' && <span className="ml-1.5 text-xs font-normal text-terracotta">上課</span>}</b>
              <span className="block truncate text-xs text-muted">{where(s)}</span>
              {p && from && <span className="tnum block text-xs text-sage-deep">{prev.length ? '再走' : startName}約 {fmtDistance(distance(from, p))}</span>}
              {place && <button onClick={() => put(s, other)} disabled={full[other]} className="-my-1 h-8 text-xs text-caramel underline decoration-dotted underline-offset-4 disabled:opacity-40">改到{other === 'before' ? '傳道前' : '傳道後'}</button>}
            </span>
            <span className="flex shrink-0">
              <button onClick={() => move(when, i, -1)} disabled={i === 0} aria-label={`${s.name} 往前`} className="grid h-10 w-9 place-items-center text-caramel disabled:opacity-25"><ChevronUp size={20} /></button>
              <button onClick={() => move(when, i, 1)} disabled={i === list.length - 1} aria-label={`${s.name} 往後`} className="grid h-10 w-9 place-items-center text-caramel disabled:opacity-25"><ChevronDown size={20} /></button>
              <button onClick={() => drop(s.id)} aria-label={`${s.name} 先不去`} className="grid h-10 w-9 place-items-center text-muted"><X size={18} /></button>
            </span>
          </li>
        )
      })}
    </ol>
  )

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="-mt-2 text-sm leading-relaxed text-muted">
        {locating ? '正在抓目前位置…' : failed ? '抓不到目前位置，先依彼此的距離排。' : place ? '依直線距離排好順序。' : '從目前位置出發，依直線距離排好順序。'}可以用箭頭調整。
      </p>

      {place && placeStop ? (
        <>
          <section className="mt-3">
            <h3 className="text-sm font-bold text-caramel">傳道前{before.length > 0 && <span className="tnum ml-1.5 font-normal text-muted">{before.length} 位</span>}</h3>
            {rows(before, 'before', here, '離你')}
            {before.length === 0 && <p className="py-1.5 text-sm text-muted">沒有排人，直接到傳道地點</p>}
            <NavLinks points={[...before, placeStop]} label={before.length ? `傳道前導航（${before.length} 位＋傳道地點）` : '導航到傳道地點'} solid={before.length > 0} />
          </section>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-card px-3 py-3" aria-label="傳道地點">
            <MapPin size={18} className="shrink-0 text-caramel" />
            <span className="min-w-0"><span className="block text-xs text-muted">傳道地點</span><b className="block text-sm leading-snug break-words">{short(place.place)}</b></span>
          </div>
          <section className="mt-4">
            <h3 className="text-sm font-bold text-caramel">傳道後{after.length > 0 && <span className="tnum ml-1.5 font-normal text-muted">{after.length} 位</span>}</h3>
            {rows(after, 'after', spot, '離傳道地點')}
            {after.length === 0 && <p className="py-1.5 text-sm text-muted">沒有排人</p>}
            <NavLinks points={after} origin={live ? null : placeStop} label={`傳道後導航（${after.length} 站）`} />
          </section>
        </>
      ) : (
        <>
          <div className="mt-2">{rows(after, 'after', here, '離你')}</div>
          {after.length === 0 && <p className="py-4 text-center text-sm text-muted">從下面選要去的人</p>}
          <NavLinks points={after} label={`用 Google 地圖導航（${after.length} 站）`} />
        </>
      )}

      {manual && total > 1 && <button onClick={() => apply(before, after, false)} className="mt-1 flex h-10 w-full items-center justify-center gap-1.5 text-sm text-sage-deep"><LocateFixed size={15} />重新自動排順序</button>}
      {total > 1 && !manual && [...before, ...after].some(s => !posOf(s)) && <p className="mt-2 text-xs leading-relaxed text-muted">沒有顯示距離的人還沒記下位置，先排在同地區的人後面。</p>}
      {missing.length > 0 && <p className="mt-2 text-xs leading-relaxed text-muted">{missing.map(s => s.name).join('、')} 還沒有地址，沒辦法排進路線。</p>}
      {!place && <p className="mt-2 text-xs leading-relaxed text-muted">這天的傳道時間如果有填地點，就能分成傳道前、傳道後來排。</p>}

      {extra.length > 0 && (
        <section className="mt-5 border-t border-line pt-3">
          <h3 className="text-sm font-bold text-caramel">{!place ? '順路也去看看' : spot || placeArea(place) ? '傳道地點附近的續訪' : '其他續訪'}</h3>
          <p className="mt-0.5 text-xs text-muted">加入後，「下次探訪」會排在 {dayLabel}</p>
          <ul className="mt-1 divide-y divide-line">
            {shown.map(({ s, d, next }) => (
              <li key={s.id} className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-medium">{s.name}{s.kind === 'study' && <span className="ml-1.5 text-xs font-normal text-terracotta">上課</span>}</b>
                  <span className="block truncate text-xs text-muted">{where(s)}</span>
                  {Number.isFinite(d) && <span className="tnum block text-xs text-sage-deep">{place && spot ? '離傳道地點' : '離路線'}約 {fmtDistance(d)}</span>}
                  {next && <span className="tnum block text-xs text-muted">原本排 {labelDay(next)}</span>}
                </span>
                {place ? (
                  <span className="grid shrink-0 grid-cols-2 gap-1">
                    <button onClick={() => add(s, 'before')} disabled={!!busy || full.before} aria-label={`${s.name} 加到傳道前`} className="flex h-10 items-center gap-0.5 rounded-lg border border-line px-2 text-xs text-sage-deep disabled:opacity-40"><Plus size={13} />傳道前</button>
                    <button onClick={() => add(s, 'after')} disabled={!!busy || full.after} aria-label={`${s.name} 加到傳道後`} className="flex h-10 items-center gap-0.5 rounded-lg border border-line px-2 text-xs text-sage-deep disabled:opacity-40"><Plus size={13} />傳道後</button>
                  </span>
                ) : (
                  <button onClick={() => add(s, 'after')} disabled={!!busy || full.after} aria-label={`${s.name} 加入`} className="flex h-10 shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 text-sm text-sage-deep disabled:opacity-40"><Plus size={15} />加入</button>
                )}
              </li>
            ))}
          </ul>
          {extra.length > shown.length && <button onClick={() => setAll(true)} className="h-10 w-full text-sm text-muted">看全部 {extra.length} 位</button>}
        </section>
      )}
    </Sheet>
  )
}
