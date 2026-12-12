/** 從台灣地址抓出地區（例如「桃園市中壢區環北路」→ 中壢區） */
export function parseArea(address: string): string {
  const a = address.replace(/\s/g, '').replace(/^(台灣|臺灣)/, '').replace(/^\d{3,6}/, '')
  const m = a.match(/^(?:.{2}[縣市])?(.{1,3}?[區鄉鎮市])/)
  return m ? m[1] : ''
}

export interface LatLng { lat: number; lng: number }

/** 兩點直線距離（公尺） */
export function distance(a: LatLng, b: LatLng): number {
  const R = 6371000, rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
export function fmtDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`
}

export function getPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('這支手機不支援定位')); return }
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      e => reject(new Error(e.code === 1 ? '沒有定位權限：請到 iPhone 設定允許 Safari 使用位置' : '目前抓不到位置，請稍後再試')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  })
}

/** 導航連結：有座標用座標，沒有就用地址 */
export function mapLinks(address: string | null, pos: LatLng | null) {
  const q = pos ? `${pos.lat},${pos.lng}` : (address ?? '')
  const enc = encodeURIComponent(q)
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${enc}`,
    apple: `https://maps.apple.com/?daddr=${enc}`,
  }
}
