import { useEffect, useState } from 'react'
import { ChevronLeft, LogOut, ShieldCheck } from '../components/icons'
import { supabase } from '../lib/supabase'
import { getDisplayName, saveDisplayName } from '../data/profile'
import { useToast } from '../components/Toast'
import { friendlyError } from '../lib/errors'
import { BackupSection } from '../components/BackupSection'

export const APP_VERSION = '0.13.0'

export function SettingsPage({ email, userId, onBack, onChanged }: { email: string; userId: string; onBack: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [saved, setSaved] = useState('')
  useEffect(() => { getDisplayName().then(n => { setName(n); setSaved(n) }).catch(() => {}) }, [])
  async function saveName() {
    if (name.trim() === saved.trim()) return
    try { await saveDisplayName(userId, name); setSaved(name); toast('名字已更新') } catch (e) { toast(friendlyError(e), 'error') }
  }
  async function signOut() {
    await supabase.auth.signOut()
    try { sessionStorage.clear() } catch { /* 忽略 */ }
  }
  return (
    <div className="mx-auto max-w-md px-4 pb-28 md:max-w-xl md:px-8 md:pb-12">
      <header className="safe-t flex items-center gap-1 pt-4">
        <button onClick={onBack} aria-label="返回" className="grid h-11 w-10 place-items-center text-caramel"><ChevronLeft size={24} /></button>
        <h1 className="text-xl font-bold text-caramel">設定</h1>
      </header>
      <section className="mt-4 divide-y divide-line rounded-2xl bg-card">
        <label data-tour="report-name" className="flex items-center justify-between gap-3 p-4"><span className="shrink-0 text-muted">報告上的名字</span>
          <input value={name} onChange={e => setName(e.target.value)} onBlur={saveName} maxLength={50} placeholder="例如：心萱"
            className="h-10 w-40 rounded-lg border border-line bg-white/60 px-3 text-right" /></label>
        <div className="flex justify-between gap-3 p-4"><span className="text-muted">帳號</span><span className="min-w-0 truncate">{email}</span></div>
        <div className="flex justify-between p-4"><span className="text-muted">版本</span><span className="tnum">{APP_VERSION}</span></div>
        <div className="flex justify-between p-4"><span className="text-muted">資料同步</span><span className="text-sage-deep">即時儲存到雲端</span></div>
      </section>
      <BackupSection userId={userId} onRestored={onChanged} />
      <section className="mt-4 rounded-2xl bg-card p-4 text-sm leading-relaxed">
        <p className="mb-1 flex items-center gap-1.5 font-bold"><ShieldCheck size={16} className="text-sage-deep" />隱私與安全</p>
        <p className="text-muted">所有資料只屬於你的帳號，由資料庫權限（RLS）把關：沒登入或其他帳號都讀不到、改不到。刪除帳號功能會在之後加入。</p>
      </section>
      <section data-tour="guide" className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-card p-4">
        <div><p className="font-bold">使用導覽</p><p className="text-sm text-muted">再看一次每個按鈕在哪裡</p></div>
        <button onClick={() => window.dispatchEvent(new Event('mj:tour'))} className="h-10 shrink-0 rounded-xl bg-sage-deep px-4 text-sm font-bold text-white">開始導覽</button>
      </section>
      <button onClick={signOut} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-medium text-danger">
        <LogOut size={18} /> 登出
      </button>
    </div>
  )
}
