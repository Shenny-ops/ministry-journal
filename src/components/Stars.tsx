/** 興趣程度：五顆星。可點的版本再點同一顆會清除；唯讀版本用小星星 */
function Star({ filled, size }: { filled: boolean; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={filled ? 'text-mustard' : 'text-beige'}>
      <path d="M12 2.8l2.8 5.7 6.3.9-4.55 4.43 1.07 6.27L12 17.15l-5.62 2.95 1.07-6.27L2.9 9.4l6.3-.9z"
        fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={filled ? 1 : 1.6} strokeLinejoin="round" />
    </svg>
  )
}

export function Stars({ value, onChange, size = 28, label = '興趣程度' }: { value: number; onChange?: (v: number) => void; size?: number; label?: string }) {
  if (!onChange) {
    return <span className="inline-flex items-center gap-px" aria-label={`${label} ${value} 顆星`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} filled={i <= value} size={size} />)}</span>
  }
  return (
    <span role="radiogroup" aria-label={label} className="inline-flex items-center">
      {[1, 2, 3, 4, 5].map(i => (
        <button type="button" key={i} role="radio" aria-checked={value === i} aria-label={`${i} 顆星`}
          onClick={() => onChange(value === i ? 0 : i)} className="grid h-11 w-10 place-items-center">
          <Star filled={i <= value} size={size} />
        </button>
      ))}
    </span>
  )
}
