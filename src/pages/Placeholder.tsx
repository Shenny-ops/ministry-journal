export function Placeholder({ title, en, phase, items }: { title: string; en: string; phase: string; items: string[] }) {
  return (
    <div className="mx-auto max-w-md px-4 pb-28">
      <header className="safe-t pt-4">
        <p className="text-[0.7rem] font-medium tracking-wide text-caramel-light">{en}</p>
        <h1 className="text-xl font-bold text-caramel">{title}</h1>
      </header>
      <div className="mt-6 rounded-2xl bg-card p-5">
        <p className="font-bold">{phase}會做這一頁</p>
        <ul className="mt-3 space-y-1.5 text-sm text-muted">
          {items.map(i => <li key={i}>・{i}</li>)}
        </ul>
      </div>
    </div>
  )
}
