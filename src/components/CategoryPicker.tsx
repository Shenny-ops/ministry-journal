import { CATEGORIES, type Category } from '../lib/categories'

export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <div role="radiogroup" aria-label="類別" className="grid grid-cols-3 gap-1 rounded-xl bg-paper/70 p-1">
      {CATEGORIES.map(c => (
        <button type="button" key={c.id} role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)}
          className={`h-10 rounded-lg text-sm font-medium ${value === c.id
            ? c.id === 'ministry' ? 'bg-sage-deep text-white' : 'bg-caramel-light text-white'
            : 'text-muted'}`}>
          {c.label}
        </button>
      ))}
    </div>
  )
}
