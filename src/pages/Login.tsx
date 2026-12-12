import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setErr(friendlyError(error))
    setBusy(false)
  }
  return (
    <div className="safe-t mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <p className="text-xs font-medium tracking-wide text-caramel-light">Your personal ministry companion</p>
      <h1 className="mt-1 text-3xl font-bold text-caramel">傳道手帳</h1>
      <p className="mt-1 text-muted">Ministry Journal</p>
      <form onSubmit={submit} className="mt-10 space-y-3">
        <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email"
          className="h-12 w-full rounded-xl border border-line bg-white/70 px-4" />
        <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="密碼"
          className="h-12 w-full rounded-xl border border-line bg-white/70 px-4" />
        {err && <p className="text-sm text-danger">{err}</p>}
        <button disabled={busy} className="h-12 w-full rounded-xl bg-sage-deep font-bold text-white disabled:opacity-50">{busy ? '登入中…' : '登入'}</button>
      </form>
      <p className="mt-6 text-xs leading-relaxed text-muted">這是私人 App，不開放註冊。帳號由你在 Supabase 後台建立。</p>
    </div>
  )
}
