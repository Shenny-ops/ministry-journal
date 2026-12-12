import { calendarGrid, toKey, WEEK } from '../lib/dates'
import { fmtShort } from '../lib/time'

interface Props {
  year: number
  month0: number
  today: string
  selected: string
  totals: Map<string, number>
  planned: Map<string, number>
  credit: Map<string, number>
  visitDays?: Set<string>
  studyDays?: Set<string>
  onSelect: (k: string) => void
}

export function Calendar({ year, month0, today, selected, totals, planned, credit, visitDays, studyDays, onSelect }: Props) {
  const all = calendarGrid(year, month0)
  const first = new Date(year, month0, 1).getDay()
  const dim = new Date(year, month0 + 1, 0).getDate()
  const days = all.slice(0, Math.ceil((first + dim) / 7) * 7)
  return (
    <div>
      <div className="grid grid-cols-7 pb-1 text-center text-xs text-caramel-light">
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
          const cr = credit.get(k)
          const rv = visitDays?.has(k)
          const st = studyDays?.has(k)
          return (
            <button key={k} onClick={() => onSelect(k)} aria-pressed={isSel}
              aria-label={`${d.getMonth() + 1} 月 ${d.getDate()} 日${total ? `，已完成 ${fmtShort(total)}` : ''}${cr ? `，折抵 ${fmtShort(cr)}` : ''}${plan ? `，規劃 ${fmtShort(plan)}` : ''}${rv ? '，預計續訪' : ''}${st ? '，預計上課' : ''}`}
              className={`flex h-[3.25rem] flex-col items-center justify-start pt-1 ${inMonth ? '' : 'opacity-35'}`}>
              <span className="relative">
              <span className={`tnum grid h-8 w-8 place-items-center rounded-full text-[0.95rem]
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
              {total ? <span className="tnum mt-0.5 text-[0.7rem] font-semibold leading-none text-caramel">{fmtShort(total)}{cr ? <i className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-sage align-middle" /> : null}</span>
                : cr ? <span className="tnum mt-0.5 text-[0.7rem] font-semibold leading-none text-sage-deep">{fmtShort(cr)}</span>
                : plan ? <span className="tnum mt-0.5 rounded border border-dashed border-caramel-light/70 px-0.5 text-[0.65rem] leading-tight text-caramel-light">{fmtShort(plan)}</span> : null}
            </button>
          )
        })}
      </div>
      <p className="mt-1 flex flex-wrap justify-end gap-x-3 gap-y-1 text-[0.7rem] text-muted">
        <span className="flex items-center gap-1"><i className="inline-block h-[7px] w-[7px] rounded-full bg-mustard" />續訪</span>
        <span className="flex items-center gap-1"><i className="inline-block h-[7px] w-[7px] rounded-full bg-terracotta" />上課</span>
        <span><b className="font-semibold text-caramel">1h</b> 傳道</span>
        <span><b className="font-semibold text-sage-deep">1h</b> 折抵</span>
        <span><span className="rounded border border-dashed border-caramel-light/70 px-0.5 text-caramel-light">1h</span> 規劃</span>
      </p>
    </div>
  )
}
