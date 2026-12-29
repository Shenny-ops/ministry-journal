import { distance, type LatLng } from './geo'

/** 路線上的一站（續訪或上課） */
export interface Stop {
  id: string
  name: string
  address: string | null
  area: string | null
  lat: number | null
  lng: number | null
  geo_source: 'gps' | 'address' | null
  kind: 'visit' | 'study'
}

/** Google 地圖連結的上限：終點＋9 個中途點；在手機瀏覽器裡開只能帶 3 個中途點 */
export const MAX_STOPS = 10
export const BROWSER_STOPS = 4
/** Google 地圖連結的長度上限 */
export const MAX_URL = 2048

export const posOf = (s: Pick<Stop, 'lat' | 'lng'>): LatLng | null => s.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng } : null

/** 給 Google 地圖的地點：在門口記下的位置最準，其次用地址，最後才用估算的座標 */
export function destOf(s: Pick<Stop, 'address' | 'lat' | 'lng' | 'geo_source'>): string {
  const p = posOf(s)
  if (p && (s.geo_source === 'gps' || !s.address)) return `${p.lat},${p.lng}`
  // 樓層、室不影響導航，拿掉可以讓網址短一點
  return (s.address ?? '').replace(/\|/g, ' ').replace(/(號(?:\s*之\s*\d+)?)[\s,，]*(?:地下)?[\d一二三四五六七八九十]+\s*(?:樓|[Ff]|室).*$/, '$1').trim()
}

/** 沒有填 origin，Google 地圖會從目前位置出發 */
export function routeUrl(stops: Stop[]): string {
  const d = stops.map(destOf)
  const way = d.slice(0, -1)
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(d[d.length - 1] ?? '')}`
    + (way.length ? `&waypoints=${encodeURIComponent(way.join('|'))}` : '') + '&travelmode=driving'
}

/** 排出直線距離最短的順序；沒有位置的人放在同地區的人後面，不然排最後 */
export function orderStops(stops: Stop[], from: LatLng | null): Stop[] {
  const placed = stops.filter(s => posOf(s)), rest = stops.filter(s => !posOf(s))
  const out = shortest(placed, from)
  for (const s of rest) {
    const at = s.area ? out.map(o => o.area).lastIndexOf(s.area) : -1
    if (at >= 0) out.splice(at + 1, 0, s); else out.push(s)
  }
  return out
}

/** 站數最多 10 站，直接算出最短的走法 */
function shortest(stops: Stop[], from: LatLng | null): Stop[] {
  const n = stops.length
  if (n < 2) return [...stops]
  const p = stops.map(s => posOf(s)!)
  const full = 1 << n
  const cost: number[][] = Array.from({ length: full }, () => new Array<number>(n).fill(Infinity))
  const prev: number[][] = Array.from({ length: full }, () => new Array<number>(n).fill(-1))
  for (let i = 0; i < n; i++) cost[1 << i][i] = from ? distance(from, p[i]) : 0
  for (let mask = 1; mask < full; mask++) for (let i = 0; i < n; i++) {
    const c = cost[mask][i]
    if (c === Infinity) continue
    for (let j = 0; j < n; j++) {
      if (mask & (1 << j)) continue
      const m = mask | (1 << j), d = c + distance(p[i], p[j])
      if (d < cost[m][j]) { cost[m][j] = d; prev[m][j] = i }
    }
  }
  let mask = full - 1, cur = 0
  for (let i = 1; i < n; i++) if (cost[mask][i] < cost[mask][cur]) cur = i
  const out: Stop[] = []
  while (cur >= 0) { out.unshift(stops[cur]); const b = prev[mask][cur]; mask &= ~(1 << cur); cur = b }
  return out
}
