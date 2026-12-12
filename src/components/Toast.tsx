import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

type Kind = 'ok' | 'error'
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; kind: Kind } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((msg: string, kind: Kind = 'ok') => {
    setT({ msg, kind })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setT(null), kind === 'error' ? 4500 : 2400)
  }, [])
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div role="status" className={`anim-fade fixed left-1/2 bottom-24 z-50 -translate-x-1/2 md:bottom-8 rounded-full px-5 py-2.5 text-sm shadow-sm ${t.kind === 'error' ? 'bg-danger text-white' : 'bg-ink text-paper'}`}>
          {t.msg}
        </div>
      )}
    </Ctx.Provider>
  )
}
