import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

// 防呆：前端只能用 Publishable key，偵測到機密金鑰就拒絕啟動
if (key && (/^sb_s[e]cret_/.test(key) || /servic[e]_role/.test(key))) {
  throw new Error('偵測到機密金鑰（secret / service_role）。請立刻到 Supabase 輪替金鑰，前端只能放 Publishable key。')
}

export const configured = Boolean(url && key)

export const supabase = createClient(url ?? 'https://invalid.local', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
