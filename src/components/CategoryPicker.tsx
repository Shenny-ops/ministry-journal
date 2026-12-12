import { CATEGORIES, catStyle, type Category } from '../lib/categories'

export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <div role="radiogroup" aria-label="類別" className="grid grid-cols-3 gap-1 rounded-xl bg-paper/70 p-1">
      {CATEGORIES.map(c => (
        <button type="button" key={c.id} role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)}
          className={`flex h-11 flex-col items-center justify-center rounded-lg text-sm font-medium leading-tight ${value === c.id ? `${catStyle(c.id).solid} text-white` : 'text-muted'}`}>
          {c.short}{c.id === 'other' && <span className="text-[0.65rem] font-normal opacity-80">折抵</span>}
        </button>
      ))}
    </div>
  )
}
