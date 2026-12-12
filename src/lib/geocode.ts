import type { LatLng } from './geo'

/**
 * 用地址查座標（OpenStreetMap Nominatim，免費、不用金鑰）。
 * 只送出地址文字，不送姓名。官方規定每秒最多 1 次，所以批次查詢會間隔 1.1 秒。
 * 台灣門牌不一定查得到，會依序退到「路名」、「地區」層級。
 */
const ENDPOINT = 'https://nominatim.openstreetmap.org/search'
const CONSENT_KEY = 'mj-geocode-ok'

export type GeoPrecision = 'exact' | 'road' | 'area'

export function geocodeAllowed(): boolean {
  try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false }
}
export function allowGeocode() {
  try { localStorage.setItem(CONSENT_KEY, '1') } catch { /* 忽略 */ }
}

function candidates(address: string): string[] {
  const a = address.replace(/\s/g, '').replace(/^(台灣|臺灣)/, '').replace(/^\d{3,6}/, '').replace(/臺/g, '台')
  const out = [a.replace(/(號).*$/, '$1')] // 去掉樓層
  const road = a.match(/^(.*?(?:路|街|大道)(?:[一二三四五六七八九十\d]+段)?)/)
  if (road) out.push(road[1])
  const area = a.match(/^((?:.{2}[縣市])?.{1,3}?[區鄉鎮市])/)
  if (area) out.push(area[1])
  return [...new Set(out)].filter(Boolean)
}

async function query(q: string): Promise<LatLng | null> {
  const url = `${ENDPOINT}?format=jsonv2&limit=1&countrycodes=tw&accept-language=zh-TW&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(res.status === 429 ? '查詢太頻繁，請稍後再試' : '地址查詢服務暫時無法使用')
  const data = await res.json() as { lat: string; lon: string }[]
  return data[0] ? { lat: Number(data[0].lat), lng: Number(data[0].lon) } : null
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function geocode(address: string): Promise<(LatLng & { precision: GeoPrecision }) | null> {
  const list = candidates(address)
  const levels: GeoPrecision[] = ['exact', 'road', 'area']
  for (let i = 0; i < list.length; i++) {
    if (i > 0) await wait(1100)
    const r = await query(list[i])
    if (r) return { ...r, precision: levels[Math.min(i, 2)] }
  }
  return null
}

/** 用座標查大概的地址（路名層級），讓使用者再補門牌 */
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=zh-TW&lat=${lat}&lon=${lng}`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) return null
  const d = await res.json() as { address?: Record<string, string> }
  const a = d.address
  if (!a) return null
  const city = a.city ?? a.county ?? a.state ?? ''
  const district = a.suburb ?? a.city_district ?? a.town ?? a.village ?? ''
  const road = a.road ?? ''
  const no = a.house_number ? `${a.house_number}號` : ''
  const out = `${city}${district}${road}${no}`
  return out || null
}

export { wait }
