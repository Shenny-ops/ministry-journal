import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Tab } from './BottomNav'

export type TourView = Tab | 'settings'

// 操作導覽：一步一步帶到實際的按鈕，正在講的地方亮、其他暗下來（聚光燈）。
// 看過就記在這台裝置（每個帳號分開）。
const key = (uid: string) => `mj.tour.v1.${uid}`
export function hasSeenTour(uid: string) {
  try { return localStorage.getItem(key(uid)) === 'done' } catch { return true }
}
function markSeen(uid: string) {
  try { localStorage.setItem(key(uid), 'done') } catch { /* 忽略 */ }
}

interface Step {
  view?: TourView
  target?: string // CSS selector；沒有就放在畫面中間
  optional?: boolean // 找不到就跳過
  title: string
  body: ReactNode
  example?: ReactNode
}

const Dot = ({ cls }: { cls: string }) => <i className={`inline-block h-2 w-2 rounded-full align-middle ${cls}`} />

function buildSteps(standalone: boolean, isIOS: boolean): Step[] {
  return [
    {
      title: '歡迎使用傳道手帳',
      body: <>這是只屬於你的傳道紀錄：時間、續訪、聖經學生、每月報告都在這裡。<br />接下來會一步一步帶你看實際的按鈕在哪裡，大約 2 分鐘。</>,
    },
    { view: 'home', target: '[data-tour="nav-home"]', title: '首頁', body: '每天打開先看這裡：月曆、今天的時間、要續訪和上課的人。' },
    {
      view: 'home', target: '[data-tour="calendar"]', title: '月曆',
      body: (
        <div className="space-y-1.5">
          <p>點任何一天，下面會顯示那天的紀錄。日期下方的時數：</p>
          <p><b className="text-sage-deep">綠色</b>傳道・<b className="text-terracotta">陶色</b>其他服務（折抵）・<b className="text-stone">灰色</b>休假；虛線框是還沒確認的規劃。</p>
          <p>日期旁的點點：<Dot cls="bg-mustard" /> 預計續訪・<Dot cls="bg-terracotta" /> 預計上課。</p>
        </div>
      ),
    },
    { view: 'home', target: '[data-tour="category"]', title: '先選類別', body: '傳道、其他服務（折抵，例如伯特利）、休假分開記錄。折抵和休假不會加進傳道時數，報告會寫在備註。' },
    {
      view: 'home', target: '[data-tour="quick-add"]', title: '記錄今天的時間',
      body: '按 +15m、+30m、+60m 或加減小時、分鐘，再按下面的按鈕就記好了。同一天可以記很多筆，不會互相覆蓋。',
      example: '上午 1 小時 30 分 → 按「記錄今天 1 小時 30 分」',
    },
    { view: 'home', target: '[data-tour="schedule"]', title: '排續訪、聖經課程', body: '點未來的日子可以先規劃時間，也可以按這裡排誰要續訪、誰要上課。時間不固定的學生，可以一次排好整個月。規劃傳道時間時可以順便填傳道地點，就會推薦附近的續訪，還能分成傳道前、傳道後排路線。' },
    { view: 'home', target: '[data-tour="pending"]', optional: true, title: '規劃待確認', body: '規劃的日子到了，這裡會提醒你：有去就按「完成」才算進時數，時間不一樣就「改時間」，沒去就「沒去」。' },
    { view: 'home', target: '[data-tour="overdue"]', optional: true, title: '過了日期的續訪', body: '排好的日子過了還沒有紀錄，會列在這裡。去過了就補紀錄，還沒去可以改日期，或先不排。' },
    { view: 'home', target: '[data-tour="month"]', title: '本月', body: '這個月的傳道時數和天數。其他服務、休假和規劃會分開列在下面。' },
    { view: 'visits', target: '[data-tour="nav-visits"]', title: '續訪', body: '管理所有要再去拜訪的人：地址、導航、每次談了什麼。' },
    { view: 'visits', target: '[data-tour="add-visit"]', title: '新增續訪', body: '在對方家門口新增最方便：按「記下這裡的位置」會存 GPS，地址空著還會幫你帶入路名。可以用五顆星標記興趣程度。', example: '王太太・桃園區中正路 100 號・★★★★' },
    { view: 'visits', target: '[data-tour="visit-sort"]', title: '排序和附近的人', body: '「下次探訪」看誰該去了；「感興趣」星星多的排前面；「離我最近」依你現在的位置排出附近的續訪。' },
    { view: 'students', target: '[data-tour="nav-students"]', title: '聖經學生', body: '學生的進度、每次課程紀錄、接下來的上課日。固定頻率會自動排課，可以請假或改期（只改這次，或之後都改）。' },
    { view: 'students', target: '[data-tour="add-student"]', title: '新增學生', body: '如果這位原本在續訪名單裡，到他的續訪頁按「轉成聖經學生」，之後就只在這裡管理，探訪紀錄都會保留。課程結束後還想繼續拜訪，可以按「轉回續訪」。' },
    { view: 'stats', target: '[data-tour="nav-stats"]', title: '統計', body: '傳道年度（9/1 到隔年 8/31）的累計時數和每月長條圖，過去的年度按左箭頭就能看。' },
    { view: 'stats', target: '[data-tour="goal"]', title: '年度目標', body: '想要的話可以填整年或每月的目標，會算出還差多少。中途改變的話，選從哪個月開始就好，之前的月份不會變。', example: '目標 600 小時' },
    { view: 'stats', target: '[data-tour="report"]', title: '每月報告', body: '每月 1 日首頁也會提醒。報告有名字、月份、時間、聖經學生（依上課紀錄自動帶入）、備註（折抵和休假），按「複製報告」就能貼到 LINE。' },
    { view: 'home', target: '[data-tour="nav-settings"]', title: '設定', body: '點這裡進設定，接下來看兩個重要的地方。' },
    { view: 'settings', target: '[data-tour="report-name"]', title: '報告上的名字', body: '填一次就會記住，每個月的報告都會用這個名字。' },
    { view: 'settings', target: '[data-tour="backup"]', title: '備份（很重要）', body: '免費方案沒有自動備份，建議每個月按一次「下載完整備份」，存到 iCloud 或雲端硬碟。超過 30 天沒備份，首頁會提醒。' },
    {
      view: 'settings', target: '[data-tour="guide"]', title: '想再看一次',
      body: <>隨時可以在這裡重新打開導覽。{!standalone && <><br />小提醒：{isIOS ? '用 Safari 按「分享」→「加入主畫面」' : '在瀏覽器選單按「加到主畫面」'}，就能像 App 一樣打開。</>}</>,
    },
    { view: 'home', title: '準備好了', body: '開始使用吧！先試著記一筆今天的傳道時間，或新增一位續訪。' },
  ]
}

function findVisible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el
  }
  return null
}

const PAD = 8
/** 太高的目標只亮上面一段，避免說明卡片蓋住重點 */
function measure(el: HTMLElement): DOMRect {
  const r = el.getBoundingClientRect()
  return r.height > window.innerHeight * 0.45 ? new DOMRect(r.left, r.top, r.width, window.innerHeight * 0.32) : r
}

export function WelcomeTour({ open, uid, view, navigate, onClose }: { open: boolean; uid: string; view: TourView; navigate: (v: TourView) => void; onClose: () => void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [moving, setMoving] = useState(false)
  const [lost, setLost] = useState(false)
  const dir = useRef(1)
  const target = useRef<HTMLElement | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(220)
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = !!(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)
  const steps = buildSteps(standalone, isIOS)
  const step = steps[i]
  const last = i === steps.length - 1

  useEffect(() => { if (open) { setI(0); dir.current = 1 } }, [open])

  // 換步驟：切到那一頁 → 等目標出現 → 捲到畫面中間 → 量位置
  useEffect(() => {
    if (!open) return
    let cancelled = false
    target.current = null
    setRect(null)
    setLost(false)
    if (step.view && step.view !== view) { navigate(step.view); return }
    if (!step.target) return
    setMoving(true)
    const started = Date.now()
    const tick = () => {
      if (cancelled) return
      const el = findVisible(step.target!)
      if (el) {
        target.current = el
        const tall = el.getBoundingClientRect().height > window.innerHeight * 0.45
        if (tall) window.scrollBy({ top: el.getBoundingClientRect().top - 90, behavior: 'auto' })
        else el.scrollIntoView({ block: 'center', behavior: 'auto' })
        requestAnimationFrame(() => { if (!cancelled) { setRect(measure(el)); setMoving(false) } })
        return
      }
      if (Date.now() - started > 2000) {
        setMoving(false)
        setLost(true)
        if (step.optional) setI(v => Math.max(0, Math.min(steps.length - 1, v + dir.current)))
        return
      }
      window.setTimeout(tick, 100)
    }
    tick()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, view])

  // 捲動或轉向時跟著更新
  useEffect(() => {
    if (!open) return
    const update = () => { setVp({ w: window.innerWidth, h: window.innerHeight }); if (target.current) setRect(measure(target.current)) }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [open])

  useLayoutEffect(() => { if (card.current) setCardH(card.current.offsetHeight) }, [i, rect, open, vp])

  const finish = useCallback(() => { markSeen(uid); onClose(); navigate('home'); window.scrollTo(0, 0) }, [uid, onClose, navigate])
  const go = (d: number) => { dir.current = d; setI(v => Math.max(0, Math.min(steps.length - 1, v + d))) }

  if (!open) return null
  const ready = !moving && (!step.target || !!rect || lost)

  // 說明卡片：目標在下半部就放上面，反之放下面
  const cardW = Math.min(360, vp.w - 24)
  let cardStyle: CSSProperties
  if (rect) {
    const above = rect.top + rect.height / 2 > vp.h / 2
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - cardW / 2, vp.w - cardW - 12))
    cardStyle = above
      ? { left, width: cardW, top: Math.max(12, rect.top - PAD - 14 - cardH) }
      : { left, width: cardW, top: Math.min(vp.h - cardH - 12, rect.bottom + PAD + 14) }
  } else {
    cardStyle = { left: (vp.w - cardW) / 2, width: cardW, top: Math.max(12, (vp.h - cardH) / 2) }
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="操作導覽">
      <div className="absolute inset-0" />
      {rect
        ? <div className="tour-hole pointer-events-none fixed rounded-2xl" style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }} />
        : <div className="pointer-events-none fixed inset-0 bg-[rgb(30_22_16/0.62)]" />}
      <div ref={card} key={i} className={`fixed rounded-2xl bg-paper p-5 text-ink shadow-2xl ${ready ? 'tour-card-in' : 'invisible'}`} style={cardStyle} aria-live="polite">
        <div className="mb-2 flex items-center justify-between">
          <p className="tnum text-xs text-muted">{i + 1} / {steps.length}</p>
          {!last && <button type="button" onClick={finish} className="-mr-2 px-2 py-1 text-sm text-muted">跳過</button>}
        </div>
        <h2 className="mb-2 text-lg font-bold leading-snug text-caramel">{step.title}</h2>
        <div className="text-[0.9375rem] leading-relaxed text-ink/85">{step.body}</div>
        {step.example && (
          <p className="mt-3 rounded-xl border border-dashed border-sage/50 bg-card px-3 py-2 text-sm text-ink/80">
            <span className="mr-1.5 text-xs font-medium text-sage-deep">範例</span>{step.example}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          {i > 0 && <button type="button" onClick={() => go(-1)} className="min-h-10 rounded-full px-4 text-sm text-muted">上一步</button>}
          <button type="button" onClick={() => (last ? finish() : go(1))} className="ml-auto min-h-10 rounded-full bg-sage-deep px-5 text-sm font-bold text-white">{last ? '開始使用' : '下一步'}</button>
        </div>
      </div>
    </div>
  )
}
