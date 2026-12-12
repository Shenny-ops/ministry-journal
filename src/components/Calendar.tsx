import { calendarGrid, toKey, WEEK } from '../lib/dates'
import { fmtShort } from '../lib/time'

interface Props {
  year: number
  month0: number
  today: string
  selected: string
  totals: Map<string, number>
  planned: Map<string, number>
  plannedCredit: Map<string, number>
  leave: Map<string, number>
  plannedLeave: Map<string, number>
  credit: Map<string, number>
  visitDays?: Set<string>
  studyDays?: Set<string>
  onSelect: (k: string) => void
}

export function Calendar({ year, month0, today, selected, totals, planned, plannedCredit, leave, plannedLeave, credit, visitDays, studyDays, onSelect }: Props) {
  const all = calendarGrid(year, month0)
  const first = new Date(year, month0, 1).getDay()
  const dim = new Date(year, month0 + 1, 0).getDate()
  const days = all.slice(0, Math.ceil((first + dim) / 7) * 7)
  return (
    <div>
      <div className="grid grid-cols-7 pb-1 text-center text-xs text-caramel-light md:pb-2 md:text-sm">
        {WEEK.map(w => <div key={w}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {days.map(d => {
          const k = toKey(d)
          const inMonth = d.getMonth() === month0
          const isToday = k === today
          const isSel = k === selected
          const total = totals.get(k)
          const plan = planned.get(k)
          const planC = plannedCredit.get(k)
          const lv = leave.get(k)
          const planL = plannedLeave.get(k)
          const cr = credit.get(k)
          const rv = visitDays?.has(k)
          const st = studyDays?.has(k)
          return (
            <button key={k} onClick={() => onSelect(k)} aria-pressed={isSel}
              aria-label={`${d.getMonth() + 1} 月 ${d.getDate()} 日${total ? `，已完成 ${fmtShort(total)}` : ''}${cr ? `，折抵 ${fmtShort(cr)}` : ''}${plan ? `，規劃傳道 ${fmtShort(plan)}` : ''}${planC ? `，規劃折抵 ${fmtShort(planC)}` : ''}${lv ? `，休假 ${fmtShort(lv)}` : ''}${planL ? `，規劃休假 ${fmtShort(planL)}` : ''}${rv ? '，預計續訪' : ''}${st ? '，預計上課' : ''}`}
              className={`flex h-[3.25rem] flex-col items-center justify-start pt-1 md:h-[4.75rem] md:pt-2 ${inMonth ? '' : 'opacity-35'}`}>
              <span className="relative">
              <span className={`tnum grid h-8 w-8 place-items-center rounded-full text-[0.95rem] md:h-10 md:w-10 md:text-lg
                ${isSel ? 'bg-sage-deep font-bold text-white' : isToday ? 'bg-sage-soft font-bold text-sage-deep' : k > today ? 'text-muted' : ''}`}>
                {d.getDate()}
              </span>
              {(rv || st) && (
                <span className="absolute top-0.5 -right-1.5 flex flex-col gap-[3px]" aria-hidden>
                  {rv && <i className="block h-[7px] w-[7px] rounded-full bg-mustard ring-2 ring-paper" />}
                  {st && <i className="block h-[7px] w-[7px] rounded-full bg-terracotta ring-2 ring-paper" />}
                </span>
              )}
              </span>
              <CellLabel total={total} cr={cr} lv={lv} plan={plan} planC={planC} planL={planL} />
            </button>
          )
        })}
      </div>
      <p className="mt-1 flex flex-wrap justify-end gap-x-3 gap-y-1 text-[0.7rem] text-muted">
        <span className="flex items-center gap-1"><i className="inline-block h-[7px] w-[7px] rounded-full bg-mustard" />續訪</span>
        <span className="flex items-center gap-1"><i className="inline-block h-[7px] w-[7px] rounded-full bg-terracotta" />上課</span>
        <span><b className="font-semibold text-sage-deep">1h</b> 傳道</span>
        <span><b className="font-semibold text-terracotta">1h</b> 折抵</span>
        <span><b className="font-semibold text-stone">1h</b> 休假</span>
        <span><span className="rounded border border-dashed border-muted/60 px-0.5 text-muted">1h</span> 規劃</span>
      </p>
    </div>
  )
}

/** 日期下方的時數：綠色＝傳道、陶色＝其他服務（折抵）、灰色＝休假；虛線框＝規劃。同一天還有其他種類就加一個小點 */
function CellLabel({ total, cr, lv, plan, planC, planL }: { total?: number; cr?: number; lv?: number; plan?: number; planC?: number; planL?: number }) {
  const items = [
    total ? { min: total, cls: 'font-semibold text-sage-deep', dot: 'bg-sage-deep', dashed: false } : null,
    cr ? { min: cr, cls: 'font-semibold text-terracotta', dot: 'bg-terracotta', dashed: false } : null,
    lv ? { min: lv, cls: 'font-semibold text-stone', dot: 'bg-stone', dashed: false } : null,
    plan ? { min: plan, cls: 'border-sage-deep/80 text-sage-deep', dot: 'bg-sage', dashed: true } : null,
    planC ? { min: planC, cls: 'border-terracotta/80 text-terracotta', dot: 'bg-terracotta/60', dashed: true } : null,
    planL ? { min: planL, cls: 'border-stone/80 text-stone', dot: 'bg-stone/60', dashed: true } : null,
  ].filter(Boolean) as { min: number; cls: string; dot: string; dashed: boolean }[]
  if (!items.length) return null
  const [first, ...rest] = items
  return (
    <span className="mt-0.5 flex items-center gap-0.5">
      <span className={`tnum leading-tight ${first.dashed ? 'rounded border border-dashed px-0.5 text-[0.65rem] md:text-xs' : 'text-[0.7rem] leading-none md:text-sm'} ${first.cls}`}>{fmtShort(first.min)}</span>
      {rest.slice(0, 2).map((r, i) => <i key={i} className={`inline-block h-1.5 w-1.5 rounded-full ${r.dot}`} />)}
    </span>
  )
}
