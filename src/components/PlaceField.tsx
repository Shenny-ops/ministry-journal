import { useState } from 'react'
import { Check, LocateFixed, MapPin } from './icons'
import { Field, inputCls } from './Field'
import { getPosition, type LatLng } from '../lib/geo'
import { useToast } from './Toast'

/** 傳道地點（選填）：可以點最近去過的，或直接打地址 */
export function PlaceField({ value, onChange, here, onHere, recent, disabled }: {
  value: string; onChange: (v: string) => void; here: LatLng | null; onHere: (p: LatLng | null) => void; recent: string[]; disabled?: boolean
}) {
  const toast = useToast()
  const [locating, setLocating] = useState(false)
  async function locate() {
    setLocating(true)
    try { onHere(await getPosition()); toast('已記下目前位置') }
    catch (e) { toast((e as Error).message, 'error') }
    finally { setLocating(false) }
  }
  if (disabled) return <p className="mt-3 rounded-xl bg-card p-3 text-xs text-muted">傳道地點：要先在 Supabase 執行最新的 SQL（012）才能使用。</p>
  const chips = recent.filter(r => r !== value.trim() && r.includes(value.trim())).slice(0, 5)
  return (
    <div className="mt-3">
      <Field as="div" label="傳道地點（選填）">
        <input value={value} onChange={e => onChange(e.target.value)} maxLength={200} aria-label="傳道地點" placeholder="地址，例如：桃園市中壢區環北路 50 號" className={inputCls} />
      </Field>
      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="最近去過的地點">
          {chips.map(r => (
            <button type="button" key={r} onClick={() => { onChange(r); onHere(null) }} className="flex h-9 max-w-full items-center gap-1 rounded-full border border-line px-3 text-sm text-caramel"><MapPin size={14} className="shrink-0" /><span className="truncate">{r}</span></button>
          ))}
        </div>
      )}
      {value.trim() && (
        <>
          <button type="button" onClick={here ? () => onHere(null) : locate} disabled={locating}
            className={`mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm ${here ? 'bg-sage-soft font-medium text-sage-deep' : 'text-muted'}`}>
            {here ? <><Check size={16} />已記下這裡的位置・按這裡取消</> : <><LocateFixed size={16} />{locating ? '定位中…' : '人在現場的話，可以記下這裡的位置'}</>}
          </button>
          <p className="mt-1 text-xs leading-relaxed text-muted">存檔後會推薦附近的續訪。沒記下位置時，會用這個地點查大概的位置（只送出地點文字給 OpenStreetMap）。</p>
        </>
      )}
    </div>
  )
}
