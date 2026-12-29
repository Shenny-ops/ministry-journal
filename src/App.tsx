import { useEffect, useState } from 'react'
import { useAuth } from './hooks/useAuth'
import { configured } from './lib/supabase'
import { BottomNav, type Tab } from './components/BottomNav'
import { Home } from './pages/Home'
import { Stats } from './pages/Stats'
import { ReturnVisits } from './pages/ReturnVisits'
import { Students } from './pages/Students'
import { SettingsPage } from './pages/Settings'
import { Login } from './pages/Login'
import { fixOldEndedStudents } from './data/students'
import { WelcomeTour, hasSeenTour, type TourView } from './components/WelcomeTour'

export function App() {
  const { session, ready } = useAuth()
  const [tab, setTab] = useState<Tab>('home')
  const [settings, setSettings] = useState(false)
  const [version, setVersion] = useState(0)
  const [contactId, setContactId] = useState<string | null>(null)
  const [studentId, setStudentId] = useState<string | null>(null)
  const [tour, setTour] = useState(false)
  const bump = () => setVersion(v => v + 1)

  // 換帳號或登出時回到首頁、清掉畫面狀態，避免看到前一個帳號的資料
  const uid = session?.user.id
  useEffect(() => { setTab('home'); setSettings(false); setContactId(null); setStudentId(null); setVersion(v => v + 1) }, [uid])

  // 舊資料整理：以前課程結束、續訪沒跟著結束的人（整理完就不會再動到）
  useEffect(() => { if (uid) fixOldEndedStudents().then(changed => { if (changed) setVersion(v => v + 1) }).catch(() => {}) }, [uid])

  // 第一次登入自動打開導覽；設定頁可以再看一次
  useEffect(() => { if (uid && !hasSeenTour(uid)) setTour(true) }, [uid])
  useEffect(() => {
    const open = () => setTour(true)
    window.addEventListener('mj:tour', open)
    return () => window.removeEventListener('mj:tour', open)
  }, [])

  if (!configured) return <p className="p-6 text-danger">尚未設定 Supabase 連線（.env）。</p>
  if (!ready) return <div className="min-h-dvh" />
  if (!session) return <Login />

  const go = (t: Tab) => { setSettings(false); if (t === 'visits') setContactId(null); if (t === 'students') setStudentId(null); setTab(t); window.scrollTo(0, 0) }
  const openContact = (id: string) => { setSettings(false); setContactId(id); setTab('visits'); window.scrollTo(0, 0) }
  // 從首頁的備份提醒進設定，直接捲到備份那一塊
  const openBackup = () => { setSettings(true); setTimeout(() => document.querySelector('[data-tour="backup"]')?.scrollIntoView({ block: 'center' }), 80) }
  const openStudent = (id: string) => { setSettings(false); setStudentId(id); setTab('students'); window.scrollTo(0, 0) }
  return (
    <div key={uid} className="min-h-dvh md:pl-24">
      {settings ? <SettingsPage email={session.user.email ?? ''} userId={session.user.id} onBack={() => setSettings(false)} onChanged={bump} />
        : tab === 'home' ? <Home version={version} bump={bump} onSettings={() => setSettings(true)} onBackup={openBackup} userId={session.user.id} onOpenContact={openContact} onOpenStudent={openStudent} />
        : tab === 'stats' ? <Stats version={version} bump={bump} userId={session.user.id} />
        : tab === 'visits' ? <ReturnVisits version={version} bump={bump} openId={contactId} setOpenId={id => { setContactId(id); window.scrollTo(0, 0) }} onOpenStudent={openStudent} />
        : <Students version={version} bump={bump} openId={studentId} setOpenId={id => { setStudentId(id); window.scrollTo(0, 0) }} onOpenContact={openContact} />}
      <BottomNav tab={tab} onChange={go} />
      <WelcomeTour open={tour} uid={session.user.id} view={settings ? 'settings' : tab}
        navigate={(v: TourView) => { setContactId(null); setStudentId(null); if (v === 'settings') setSettings(true); else { setSettings(false); setTab(v) } }}
        onClose={() => setTour(false)} />
    </div>
  )
}
