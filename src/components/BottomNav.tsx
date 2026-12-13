import { CalendarDays, MapPin, BookOpen, ChartNoAxesColumn } from './icons'

export type Tab = 'home' | 'visits' | 'students' | 'stats'
const TABS: { id: Tab; label: string; Icon: typeof CalendarDays }[] = [
  { id: 'home', label: '首頁', Icon: CalendarDays },
  { id: 'visits', label: '續訪', Icon: MapPin },
  { id: 'students', label: '聖經學生', Icon: BookOpen },
  { id: 'stats', label: '統計', Icon: ChartNoAxesColumn },
]

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur md:inset-y-0 md:right-auto md:w-24 md:border-t-0 md:border-r md:pb-0">
      <div className="mx-auto grid max-w-md grid-cols-4 md:mt-20 md:grid-cols-1 md:gap-3">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} data-tour={`nav-${id}`} onClick={() => onChange(id)} aria-current={tab === id ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-xs md:h-20 md:text-sm ${tab === id ? 'font-bold text-sage-deep' : 'text-muted'}`}>
            <Icon size={22} strokeWidth={tab === id ? 2.2 : 1.7} />
            {label}
          </button>
        ))}
      </div>
    </nav>
  )
}
