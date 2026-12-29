import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, LocateFixed, Navigation, Plus, X } from './icons'
import { Sheet } from './Sheet'
import { distance, fmtDistance, getPosition, type LatLng } from '../lib/geo'
import { BROWSER_STOPS, MAX_STOPS, MAX_URL, orderStops, posOf, routeUrl, type Stop } from '../lib/route'

/** 名單上省略縣市，路名才不會被切掉 */
const place = (s: Stop) => s.address?.replace(/^\s*(?:\d{3,6}\s*)?(?:台灣|臺灣)?.{2}[縣市](?=.{1,3}[區鄉鎮市])/, '') || s.area || '已記下位置'
const usable = (s: Stop) => !!s.address || !!posOf(s)

/** 把當天的續訪、上課排成一條路線，一次交給 Google 地圖導航 */
export function RouteSheet({ open, title, stops, others, onClose }: { open: boolean; title: string; stops: Stop[]; others: Stop[]; onClose: () => void }) {
  const [list, setList] = useState<Stop[]>([])
  const [here, setHere] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)
  const [failed, setFailed] = useState(false)
  const [manual, setManual] = useState(false)
  const [all, setAll] = useState(false)
  const manualRef = useRef(false)
  manualRef.current = manual

  useEffect(() => {
    if (!open) return
    let alive = true
    setManual(false); setAll(false); setFailed(false)
    setList(orderStops(stops.filter(usable).slice(0, MAX_STOPS), here))
    setLocating(true)
    getPosition()
      .then(p => { if (!alive) return; setHere(p); if (!manualRef.current) setList(l => orderStops(l, p)) })
      .catch(() => { if (alive) setFailed(true) })
      .finally(() => { if (alive) setLocating(false) })
    return () => { alive = false }
  }, [open])

  const move = (i: number, by: number) => {
    setManual(true)
    setList(l => { const n = [...l]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n })
  }
  const remove = (id: string) => setList(l => l.filter(s => s.id !== id))
  const add = (s: Stop) => setList(l => l.length >= MAX_STOPS ? l : manual ? [...l, s] : orderStops([...l, s], here))
  const auto = () => { setManual(false); setList(l => orderStops(l, here)) }

  const missing = stops.filter(s => !usable(s))
  const chosen = new Set(list.map(s => s.id))
  // 可以加進來的人：這天排的（被拿掉的）在前，其他續訪依離路線的遠近
  const refs = [here, ...list.map(posOf)].filter((p): p is LatLng => !!p)
  const gap = (s: Stop) => { const p = posOf(s); return p && refs.length ? Math.min(...refs.map(r => distance(r, p))) : Infinity }
  const extra = [
    ...stops.filter(s => usable(s) && !chosen.has(s.id)).map(s => ({ s, d: gap(s) })),
    ...others.filter(s => usable(s) && !chosen.has(s.id)).map(s => ({ s, d: gap(s) })).sort((a, b) => a.d - b.d),
  ]
  const shown = all ? extra : extra.slice(0, 4)

  const url = list.length ? routeUrl(list) : ''
  const tooLong = url.length > MAX_URL
  const parts: Stop[][] = []
  if (list.length > BROWSER_STOPS) for (let i = 0; i < list.length; i += BROWSER_STOPS) parts.push(list.slice(i, i + BROWSER_STOPS))

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="-mt-2 text-sm leading-relaxed text-muted">
        {locating ? '正在抓目前位置…' : failed ? '抓不到目前位置，先依彼此的距離排。' : '從目前位置出發，依直線距離排好順序。'}可以用箭頭調整。
      </p>

      <ol className="mt-2 divide-y divide-line" aria-label="路線">
        {list.map((s, i) => {
          const p = posOf(s), prev = list.slice(0, i).map(posOf).filter((x): x is LatLng => !!x)
          const before = prev.length ? prev[prev.length - 1] : here
          return (
            <li key={s.id} className="flex items-center gap-2 py-2.5">
              <span className={`tnum grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white ${s.kind === 'study' ? 'bg-terracotta' : 'bg-sage-deep'}`}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <b className="block truncate">{s.name}{s.kind === 'study' && <span className="ml-1.5 text-xs font-normal text-terracotta">上課</span>}</b>
                <span className="block truncate text-xs text-muted">{place(s)}</span>
                {p && before && <span className="tnum block text-xs text-sage-deep">{prev.length ? '再走' : '離你'}約 {fmtDistance(distance(before, p))}</span>}
              </span>
              <span className="flex shrink-0">
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${s.name} 往前`} className="grid h-10 w-9 place-items-center text-caramel disabled:opacity-25"><ChevronUp size={20} /></button>
                <button onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`${s.name} 往後`} className="grid h-10 w-9 place-items-center text-caramel disabled:opacity-25"><ChevronDown size={20} /></button>
                <button onClick={() => remove(s.id)} aria-label={`${s.name} 先不去`} className="grid h-10 w-9 place-items-center text-muted"><X size={18} /></button>
              </span>
            </li>
          )
        })}
      </ol>
      {list.length === 0 && <p className="py-4 text-center text-sm text-muted">從下面選要去的人</p>}
      {manual && list.length > 1 && <button onClick={auto} className="flex h-10 w-full items-center justify-center gap-1.5 text-sm text-sage-deep"><LocateFixed size={15} />重新自動排順序</button>}
      {list.length > 1 && list.some(s => !posOf(s)) && !manual && <p className="mt-1 text-xs leading-relaxed text-muted">沒有顯示距離的人還沒記下位置，先排在同地區的人後面。</p>}
      {missing.length > 0 && <p className="mt-1 text-xs leading-relaxed text-muted">{missing.map(s => s.name).join('、')} 還沒有地址，沒辦法排進路線。</p>}

      {url && !tooLong && (
        <a href={url} target="_blank" rel="noopener" className="mt-3 flex h-12 items-center justify-center gap-1.5 rounded-xl bg-sage-deep font-bold text-white"><Navigation size={18} />用 Google 地圖導航（{list.length} 站）</a>
      )}
      {parts.length > 0 && (
        <div className="mt-2 text-center text-xs leading-relaxed text-muted">
          {tooLong ? '這條路線太長，請分段開：' : `手機沒裝 Google 地圖 App 的話，一次最多 ${BROWSER_STOPS} 站，請分段開：`}
          <span className="mt-1 flex flex-wrap justify-center gap-2">
            {parts.map((g, i) => <a key={i} href={routeUrl(g)} target="_blank" rel="noopener" className="tnum rounded-lg border border-line px-3 py-2 text-sm text-sage-deep">第 {i * BROWSER_STOPS + 1}{g.length > 1 ? `–${i * BROWSER_STOPS + g.length}` : ''} 站</a>)}
          </span>
        </div>
      )}

      {extra.length > 0 && (
        <section className="mt-5 border-t border-line pt-3">
          <h3 className="text-sm font-bold text-caramel">順路也去看看</h3>
          {list.length >= MAX_STOPS && <p className="mt-1 text-xs text-muted">一條路線最多 {MAX_STOPS} 站</p>}
          <ul className="mt-1 divide-y divide-line">
            {shown.map(({ s, d }) => (
              <li key={s.id}>
                <button onClick={() => add(s)} disabled={list.length >= MAX_STOPS} className="flex w-full items-center gap-2 py-2.5 text-left disabled:opacity-40">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-medium">{s.name}{s.kind === 'study' && <span className="ml-1.5 text-xs font-normal text-terracotta">上課</span>}</b>
                    <span className="tnum block truncate text-xs text-muted">{Number.isFinite(d) ? `離路線約 ${fmtDistance(d)}・` : ''}{place(s)}</span>
                  </span>
                  <span className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 text-sm text-sage-deep"><Plus size={15} />加入</span>
                </button>
              </li>
            ))}
          </ul>
          {extra.length > shown.length && <button onClick={() => setAll(true)} className="h-10 w-full text-sm text-muted">看全部 {extra.length} 位</button>}
        </section>
      )}
    </Sheet>
  )
}
