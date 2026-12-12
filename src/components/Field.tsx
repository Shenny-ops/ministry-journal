import type { ReactNode } from 'react'

export const inputCls = 'h-11 w-full rounded-xl border border-line bg-white/60 px-3'
export const areaCls = 'w-full rounded-xl border border-line bg-white/60 p-3 placeholder:text-muted/70'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-sm text-muted">{label}{hint && <span className="text-xs">{hint}</span>}</span>
      {children}
    </label>
  )
}
