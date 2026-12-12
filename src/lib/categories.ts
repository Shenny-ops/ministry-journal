/** 時間類別：傳道和折抵分開計算，折抵不會加進傳道時數 */
export type Category = 'ministry' | 'bethel' | 'other'
export const CATEGORIES: { id: Category; label: string; short: string }[] = [
  { id: 'ministry', label: '傳道', short: '傳道' },
  { id: 'bethel', label: '伯特利服務', short: '伯特利' },
  { id: 'other', label: '其他服務', short: '其他' },
]
export const catLabel = (c: Category) => CATEGORIES.find(x => x.id === c)?.label ?? '傳道'
export const isCredit = (c: Category) => c !== 'ministry'
