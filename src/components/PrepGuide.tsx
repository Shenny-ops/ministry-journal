import { useState } from 'react'
import { ChevronDown, ChevronUp } from './icons'

const PREP: { title: string; items: [string, string][] }[] = [
  {
    title: '一、用心做好續訪',
    items: [
      ['禱告', '尋求耶和華的指引。'],
      ['詳細記錄', '記下對方的興趣、想法和需要。'],
      ['盡快回訪', '把握機會，趁對方還記得上次的交談時再次拜訪。'],
    ],
  },
  {
    title: '二、為可能遇到的障礙做好準備',
    items: [
      ['對方不在家', '預備留下一封信。'],
      ['對方表示沒興趣', '了解原因，思考如何回應。'],
      ['時間有限', '準備一兩分鐘就能分享的重點。'],
      ['遇到對方家人', '預先想好如何自然地介紹來意。'],
    ],
  },
]

/** 續訪前準備：出發前看一下（展開狀態記在這台裝置） */
export function PrepGuide() {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('mj.prep.open') === '1' } catch { return false } })
  const toggle = () => setOpen(o => { try { localStorage.setItem('mj.prep.open', o ? '0' : '1') } catch { /* 忽略 */ } return !o })
  return (
    <section className="mt-4 rounded-2xl border border-line bg-card">
      <button onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span><b className="text-caramel">續訪前準備</b><span className="ml-2 text-xs text-muted">{open ? "出發前看一下" : "點開看看"}</span></span>
        {open ? <ChevronUp size={18} className="text-muted" /> : <ChevronDown size={18} className="text-muted" />}
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4">
          {PREP.map(g => (
            <div key={g.title}>
              <p className="mb-1 text-sm font-bold text-sage-deep">{g.title}</p>
              <ul className="space-y-1 text-sm leading-relaxed">
                {g.items.map(([k, v]) => <li key={k}><b className="font-semibold">{k}</b><span className="text-muted"> — </span>{v}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
