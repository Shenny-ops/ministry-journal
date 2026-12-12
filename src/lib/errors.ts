/** 把錯誤轉成中文，不把個人資料或原始訊息顯示出來 */
export function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number } | null
  const msg = err?.message ?? ''
  if (typeof navigator !== 'undefined' && !navigator.onLine) return '目前沒有網路，請連線後再試一次。'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return '網路連線不穩，請稍後再試。'
  if (/Invalid login credentials/i.test(msg)) return 'Email 或密碼不正確。'
  if (/JWT|expired|session/i.test(msg) || err?.status === 401) return '登入已過期，請重新登入。'
  if (err?.code === '42501' || /permission|row-level security/i.test(msg)) return '沒有權限執行這個動作。'
  if (['42P01', '42703', 'PGRST204', 'PGRST205'].includes(err?.code ?? '')) return '資料庫還沒更新：請先在 Supabase 執行最新的 SQL。'
  if (/未來日期|future/i.test(msg)) return '不能記錄未來的日期。'
  if (err?.code === '23503') return '這位是聖經學生，請先到「聖經學生」刪除學生資料，才能刪除續訪。'
  if (err?.code === '23514') return '資料格式不正確（時間要大於 0 分鐘）。'
  return '發生錯誤，請稍後再試。'
}
