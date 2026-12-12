import type { ReactNode } from 'react'

export const inputCls = 'h-11 w-full rounded-xl border border-line bg-white/60 px-3'
export const areaCls = 'w-full rounded-xl border border-line bg-white/60 p-3 placeholder:text-muted/70'

/** 選填的日期：iPhone 的日期欄位一點開就會填入今天、又沒有清除鍵，所以旁邊放一個「清除」 */
export function OptionalDate({ value, onChange, max, min, label }: { value: string; onChange: (v: string) => void; max?: string; min?: string; label?: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <input type="date" value={value} max={max} min={min} aria-label={label} onChange={e => onChange(e.target.value)}
        className={`${inputCls} ${value ? '' : 'text-muted'}`} />
      {value && (
        <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); onChange('') }} aria-label={`清除${label ?? '日期'}`}
          className="h-11 shrink-0 rounded-xl border border-line px-2.5 text-sm text-muted">清除</button>
      )}
    </div>
  )
}

/** 有「清除」按鈕的欄位要用 as="div"：包在 label 裡的按鈕，在 iPhone 上一按會變成點日期欄位 */
export function Field({ label, hint, children, as = 'label' }: { label: string; hint?: string; children: ReactNode; as?: 'label' | 'div' }) {
  const Tag = as
  return (
    <Tag className="block">
      <span className="mb-1 flex items-baseline justify-between text-sm text-muted">{label}{hint && <span className="text-xs">{hint}</span>}</span>
      {children}
    </Tag>
  )
}
