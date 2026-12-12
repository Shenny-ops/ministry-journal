import { useEffect, useState } from 'react'
import { useAuth } from './hooks/useAuth'
import { configured } from './lib/supabase'
import { BottomNav, type Tab } from './components/BottomNav'
import { Home } from './pages/Home'
import { Stats } from './pages/Stats'
import { Placeholder } from './pages/Placeholder'
import { ReturnVisits } from './pages/ReturnVisits'
import { SettingsPage } from './pages/Settings'
import { Login } from './pages/Login'

export function App() {
  const { session, ready } = useAuth()
  const [tab, setTab] = useState<Tab>('home')
  const [settings, setSettings] = useState(false)
  const [version, setVersion] = useState(0)
  const [contactId, setContactId] = useState<string | null>(null)
  const bump = () => setVersion(v => v + 1)

  // 換帳號或登出時回到首頁、清掉畫面狀態，避免看到前一個帳號的資料
  const uid = session?.user.id
  useEffect(() => { setTab('home'); setSettings(false); setContactId(null); setVersion(v => v + 1) }, [uid])

  if (!configured) return <p className="p-6 text-danger">尚未設定 Supabase 連線（.env）。</p>
  if (!ready) return <div className="min-h-dvh" />
  if (!session) return <Login />

  const go = (t: Tab) => { setSettings(false); if (t === 'visits') setContactId(null); setTab(t); window.scrollTo(0, 0) }
  const openContact = (id: string) => { setSettings(false); setContactId(id); setTab('visits'); window.scrollTo(0, 0) }
  return (
    <div key={uid} className="min-h-dvh">
      {settings ? <SettingsPage email={session.user.email ?? ''} userId={session.user.id} onBack={() => setSettings(false)} onChanged={bump} />
        : tab === 'home' ? <Home version={version} bump={bump} onSettings={() => setSettings(true)} userId={session.user.id} onOpenContact={openContact} />
        : tab === 'stats' ? <Stats version={version} bump={bump} userId={session.user.id} />
        : tab === 'visits' ? <ReturnVisits version={version} bump={bump} openId={contactId} setOpenId={id => { setContactId(id); window.scrollTo(0, 0) }} />
        : <Placeholder title="聖經學生" en="Bible students" phase="第三階段" items={['學生名單與學習進度', '每次課程紀錄', '續訪一鍵轉成聖經學生（保留所有歷史）', '每月聖經研究個數自動計算']} />}
      <BottomNav tab={tab} onChange={go} />
    </div>
  )
}
