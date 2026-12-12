/** 時間一律以「總分鐘數」儲存，顯示時才轉換 */
export function fmtShort(min: number): string {
  const h = Math.floor(min / 60), m = min % 60
  if (h && m) return `${h}h${m}`
  if (h) return `${h}h`
  return `${m}m`
}
export function fmtLong(min: number): string {
  const h = Math.floor(min / 60), m = min % 60
  if (h && m) return `${h} 小時 ${m} 分`
  if (h) return `${h} 小時`
  return `${m} 分鐘`
}
export function fmtParts(min: number) {
  return { h: Math.floor(min / 60), m: min % 60 }
}
