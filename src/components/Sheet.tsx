import { useEffect, type ReactNode } from 'react'

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center md:p-6">
      <div className="anim-fade absolute inset-0 bg-ink/30" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="anim-sheet safe-b relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-paper px-5 pt-3 pb-5 md:max-h-[85dvh] md:max-w-lg md:rounded-2xl md:px-7 md:pt-5 md:pb-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-beige md:hidden" />
        <h2 className="mb-4 text-lg font-bold text-caramel">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function Confirm({ open, text, okLabel, onOk, onCancel, tone = 'danger' }: { open: boolean; text: string; okLabel: string; onOk: () => void; onCancel: () => void; tone?: 'danger' | 'ok' }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="anim-fade absolute inset-0 bg-ink/40" onClick={onCancel} />
      <div role="alertdialog" aria-modal="true" className="anim-fade relative w-full max-w-xs rounded-2xl bg-paper p-5 text-center">
        <p className="mb-5 whitespace-pre-line leading-relaxed">{text}</p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onCancel} className="h-11 rounded-xl bg-card font-medium">取消</button>
          <button onClick={onOk} className={`h-11 rounded-xl font-medium text-white ${tone === 'ok' ? 'bg-sage-deep' : 'bg-danger'}`}>{okLabel}</button>
        </div>
      </div>
    </div>
  )
}
