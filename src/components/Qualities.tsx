/** 美好特質小標籤：名字後面小小的顯示 */
export function Qualities({ list, max, size = 'sm' }: { list?: string[]; max?: number; size?: 'xs' | 'sm' }) {
  if (!list?.length) return null
  const shown = max ? list.slice(0, max) : list
  const more = max && list.length > max ? list.length - max : 0
  const cls = size === 'xs' ? 'px-1.5 text-[0.68rem]' : 'px-2 py-0.5 text-xs'
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1" aria-label={`美好特質：${list.join('、')}`}>
      {shown.map(q => <span key={q} className={`shrink-0 rounded-full bg-[#F5ECD6] leading-snug text-[#8A6A22] ${cls}`}>{q}</span>)}
      {more > 0 && <span className={`shrink-0 text-muted ${size === 'xs' ? 'text-[0.68rem]' : 'text-xs'}`}>+{more}</span>}
    </span>
  )
}
