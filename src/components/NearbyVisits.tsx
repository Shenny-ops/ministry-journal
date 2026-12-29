import { useState } from 'react'
import { Plus } from './icons'
import { Stars } from './Stars'
import { placeArea, placePos, type EntryPlace } from '../data/places'
import type { Contact } from '../data/contacts'
import { byNear, NEAR_METERS, nearness } from '../lib/route'
import { fmtDistance } from '../lib/geo'
import { labelDay } from '../lib/dates'

/** 首頁：這天傳道地點附近的續訪，可以直接排在傳道前或傳道後 */
export function NearbyVisits({ place, contacts, onOpen, onAdd, onMore }: {
  place: EntryPlace; contacts: Contact[]; onOpen: (id: string) => void
  onAdd: (c: Contact, when: 'before' | 'after') => Promise<void>; onMore: () => void
}) {
  const [busy, setBusy] = useState('')
  const pos = placePos(place), area = placeArea(place)
  const all = contacts.map(c => ({ c, ...nearness(pos, area, c) })).sort(byNear)
  const near = all.filter(x => x.d <= NEAR_METERS || (x.d === Infinity && x.same))
  const shown = near.slice(0, 3)
  const noPos = pos ? contacts.filter(c => c.address && c.lat == null).length : 0
  const closest = all[0] && Number.isFinite(all[0].d) ? all[0] : null
  async function add(c: Contact, when: 'before' | 'after') {
    setBusy(c.id)
    try { await onAdd(c, when) } finally { setBusy('') }
  }
  if (!contacts.length) return null
  return (
    <section className="mt-3 border-t border-line pt-3" data-tour="nearby">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-xs text-muted"><i className="h-2 w-2 shrink-0 rounded-full bg-mustard" />傳道地點附近的續訪</h3>
        <button onClick={onMore} className="h-8 shrink-0 px-1 text-xs text-caramel">看全部</button>
      </div>
      {shown.length === 0 && (
        <p className="py-1.5 text-sm leading-relaxed text-muted">
          {!pos && !area ? '還不知道這個地點在哪裡。填完整地址，或到現場編輯這筆時間、按「記下這裡的位置」，就會推薦。'
            : `附近 ${NEAR_METERS / 1000} 公里內沒有還沒排的續訪${closest ? `，最近的是 ${closest.c.name}（約 ${fmtDistance(closest.d)}）` : ''}。`}
        </p>
      )}
      <ul>
        {shown.map(({ c, d }) => (
          <li key={c.id} className="flex items-center gap-2 py-1.5">
            <button onClick={() => onOpen(c.id)} className="min-w-0 flex-1 py-1 text-left">
              <span className="flex items-center gap-1.5"><b className="min-w-0 truncate">{c.name}</b>{c.interest > 0 && <Stars value={c.interest} size={11} />}</span>
              <span className="tnum block text-xs leading-relaxed text-muted">
                <span className="text-sage-deep">{Number.isFinite(d) ? `約 ${fmtDistance(d)}` : '同地區'}</span>
                {c.last_visit_date && `・上次 ${labelDay(c.last_visit_date)}`}
                {c.next_visit_date && <span className="block">原本排 {labelDay(c.next_visit_date)}，會改到這天</span>}
              </span>
            </button>
            <span className="grid shrink-0 grid-cols-2 gap-1">
              <button onClick={() => add(c, 'before')} disabled={!!busy} aria-label={`${c.name} 排在傳道前`} className="flex h-10 items-center gap-0.5 rounded-lg border border-line px-2 text-xs text-caramel disabled:opacity-40"><Plus size={13} />傳道前</button>
              <button onClick={() => add(c, 'after')} disabled={!!busy} aria-label={`${c.name} 排在傳道後`} className="flex h-10 items-center gap-0.5 rounded-lg border border-line px-2 text-xs text-caramel disabled:opacity-40"><Plus size={13} />傳道後</button>
            </span>
          </li>
        ))}
      </ul>
      {noPos > 0 && <p className="mt-1 text-xs leading-relaxed text-muted">有 {noPos} 位還沒有位置，只能比地區。到「續訪」按「離我最近」，可以一次用地址估算。</p>}
    </section>
  )
}
