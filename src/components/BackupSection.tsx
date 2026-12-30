import { useEffect, useRef, useState } from 'react'
import { Download, Upload, FileText } from './icons'
import { Confirm } from './Sheet'
import { applyRestore, buildBackup, entriesCsv, getBackupStatus, markBackedUp, parseBackup, planRestore, type RestorePlan } from '../data/backup'
import { friendlyError } from '../lib/errors'
import { todayKey } from '../lib/dates'
import { useToast } from './Toast'

/** 存檔：加到主畫面的 App 用分享（可存到「檔案」），一般瀏覽器直接下載 */
async function saveFile(name: string, blob: Blob) {
  const file = new File([blob], name, { type: blob.type })
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  if (standalone && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: name })
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function BackupSection({ userId, onRestored }: { userId: string; onRestored: () => void }) {
  const toast = useToast()
  const [last, setLast] = useState<string | null>(null)
  const [busy, setBusy] = useState<'' | 'json' | 'csv' | 'restore'>('')
  const [plan, setPlan] = useState<RestorePlan | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { getBackupStatus().then(s => setLast(s.last)).catch(() => {}) }, [])

  async function download(kind: 'json' | 'csv') {
    setBusy(kind)
    try {
      const b = await buildBackup()
      const stamp = todayKey().replace(/-/g, '')
      if (kind === 'json') {
        await saveFile(`ministry-journal-backup-${stamp}.json`, new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }))
        await markBackedUp(userId)
        setLast(new Date().toISOString())
        onRestored()
        toast(`已備份 ${b.ministry_entries.length} 筆紀錄`)
      } else {
        await saveFile(`ministry-records-${stamp}.csv`, new Blob([entriesCsv(b)], { type: 'text/csv;charset=utf-8' }))
        toast('已匯出紀錄表')
      }
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return // 使用者取消分享
      toast(friendlyError(e), 'error')
    } finally { setBusy('') }
  }

  async function pick(f: File | undefined) {
    if (!f) return
    setBusy('restore')
    try { setPlan(await planRestore(parseBackup(await f.text()))) }
    catch (e) { toast(e instanceof Error && e.message.includes('備份檔') ? e.message : friendlyError(e), 'error') }
    finally { setBusy(''); if (fileRef.current) fileRef.current.value = '' }
  }

  async function restore() {
    if (!plan) return
    setBusy('restore')
    try { await applyRestore(plan, userId); toast(`已還原 ${plan.entries.length} 筆紀錄`); setPlan(null); onRestored() }
    catch (e) { toast(friendlyError(e), 'error') }
    finally { setBusy('') }
  }

  const add = plan ? plan.entries.length + plan.goals.length + plan.reports.length + plan.contacts.length + plan.visits.length + plan.students.length + plan.sessions.length + plan.places.length + plan.changes.length + (plan.name ? 1 : 0) : 0
  const lastText = last ? new Date(last).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '還沒有備份過'

  return (
    <section className="mt-4 rounded-2xl bg-card p-4" data-tour="backup">
      <div className="flex items-baseline justify-between">
        <p className="font-bold">資料備份</p>
        <p className="tnum text-xs text-muted">上次備份：{lastText}</p>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">免費版 Supabase 沒有自動備份，建議每個月下載一次，存到 iCloud 或雲端硬碟。</p>
      <div className="mt-3 grid gap-2">
        <button onClick={() => download('json')} disabled={!!busy} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-sage-deep font-bold text-white disabled:opacity-50">
          <Download size={18} />{busy === 'json' ? '準備中…' : '下載完整備份'}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => download('csv')} disabled={!!busy} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium disabled:opacity-50">
            <FileText size={16} />{busy === 'csv' ? '準備中…' : '匯出紀錄表'}
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium disabled:opacity-50">
            <Upload size={16} />{busy === 'restore' ? '讀取中…' : '從備份還原'}
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={e => pick(e.target.files?.[0])} />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">完整備份（.json）包含時間紀錄、傳道地點、目標、月報告、續訪和聖經學生，可以用來還原；紀錄表（.csv）可以用 Excel 或 Numbers 打開。還原只會補回目前沒有的資料，不會刪除或覆蓋現有紀錄。</p>

      {plan && add === 0 && (
        <Confirm open text={`備份裡的資料目前都已經有了（${plan.existing.entries} 筆紀錄），不需要還原。`} okLabel="好" onOk={() => setPlan(null)} onCancel={() => setPlan(null)} />
      )}
      {plan && add > 0 && (
        <Confirm open
          text={`將會新增：${plan.entries.length} 筆紀錄${plan.goals.length ? `、${plan.goals.length} 個年度目標` : ''}${plan.changes.length ? `、${plan.changes.length} 個每月目標` : ''}${plan.reports.length ? `、${plan.reports.length} 份月報告` : ''}${plan.contacts.length ? `、${plan.contacts.length} 位續訪` : ''}${plan.visits.length ? `、${plan.visits.length} 次探訪紀錄` : ''}${plan.students.length ? `、${plan.students.length} 位聖經學生` : ''}${plan.sessions.length ? `、${plan.sessions.length} 次課程紀錄` : ''}${plan.places.length ? `、${plan.places.length} 個傳道地點` : ''}${plan.name ? '、報告名字' : ''}。\n已經有的 ${plan.existing.entries} 筆紀錄不會變動。要還原嗎？`}
          okLabel={busy ? '還原中…' : '還原'} tone="ok" onOk={restore} onCancel={() => setPlan(null)} />
      )}
    </section>
  )
}
