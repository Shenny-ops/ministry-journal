/**
 * 時間類別：
 * - ministry 傳道（綠色）
 * - other 其他服務（折抵，陶色）：伯特利服務也算在這裡；分開統計，不會加進傳道時數
 * - leave 休假（灰色）：不算進傳道，也不算進折抵
 */
export type Category = 'ministry' | 'other' | 'leave'
export const CATEGORIES: { id: Category; label: string; short: string }[] = [
  { id: 'ministry', label: '傳道', short: '傳道' },
  { id: 'other', label: '其他服務（折抵）', short: '其他服務' },
  { id: 'leave', label: '休假', short: '休假' },
]
export const catLabel = (c: Category) => CATEGORIES.find(x => x.id === c)?.label ?? '傳道'
export const catShort = (c: Category) => CATEGORIES.find(x => x.id === c)?.short ?? '傳道'
export const isCredit = (c: Category) => c === 'other'
export const isLeave = (c: Category) => c === 'leave'
/** 舊資料的伯特利服務一律當成其他服務 */
export const normalizeCategory = (c: string): Category => c === 'ministry' || c === 'leave' ? c : 'other'

/** 每個類別的顏色（Tailwind class 要完整寫出來才會被打包） */
export const CAT_STYLE: Record<Category, { text: string; solid: string; soft: string; border: string; dot: string; faint: string }> = {
  ministry: { text: 'text-sage-deep', solid: 'bg-sage-deep', soft: 'bg-sage-soft', border: 'border-sage-deep/80', dot: 'bg-sage-deep', faint: 'bg-sage/30' },
  other: { text: 'text-terracotta', solid: 'bg-terracotta', soft: 'bg-terracotta-soft', border: 'border-terracotta/80', dot: 'bg-terracotta', faint: 'bg-terracotta/25' },
  leave: { text: 'text-stone', solid: 'bg-stone', soft: 'bg-stone-soft', border: 'border-stone/80', dot: 'bg-stone', faint: 'bg-stone/25' },
}
export const catStyle = (c: Category) => CAT_STYLE[c] ?? CAT_STYLE.ministry
