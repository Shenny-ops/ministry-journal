import { Minus, Plus } from './icons'
import { fmtLong } from '../lib/time'

/** 小時＋分鐘（每次 5 分鐘），內部用總分鐘數，60 分自動進位，不允許負數 */
export function DurationInput({ value, onChange }: { value: number; onChange: (min: number) => void }) {
  const h = Math.floor(value / 60), m = value % 60
  const set = (v: number) => onChange(Math.max(0, Math.min(v, 24 * 60)))
  const Step = ({ label, unit, onMinus, onPlus }: { label: string; unit: string; onMinus: () => void; onPlus: () => void }) => (
    <div className="flex items-center justify-between rounded-xl bg-card px-1.5 py-1.5">
      <button type="button" onClick={onMinus} aria-label={`減少${unit}`} className="grid h-11 w-11 place-items-center rounded-lg text-caramel active:bg-beige/50"><Minus size={20} /></button>
      <span className="tnum text-2xl font-semibold">{label}<span className="ml-1 text-sm font-normal text-muted">{unit}</span></span>
      <button type="button" onClick={onPlus} aria-label={`增加${unit}`} className="grid h-11 w-11 place-items-center rounded-lg text-caramel active:bg-beige/50"><Plus size={20} /></button>
    </div>
  )
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Step label={String(h)} unit="小時" onMinus={() => set(value - 60)} onPlus={() => set(value + 60)} />
        <Step label={String(m)} unit="分" onMinus={() => set(value - 5)} onPlus={() => set(value + 5)} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[15, 30, 60].map(n => (
          <button type="button" key={n} onClick={() => set(value + n)} className="tnum h-11 rounded-xl border border-line font-medium text-sage-deep active:bg-sage-soft">+{n}m</button>
        ))}
      </div>
      <p className="mt-2 text-center text-sm text-muted">共 <b className="tnum text-ink">{value ? fmtLong(value) : '0 分鐘'}</b></p>
    </div>
  )
}
