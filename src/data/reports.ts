import { supabase } from '../lib/supabase'

/** bible_studies 是 null 代表用自動計算（當月有上課的學生數） */
export interface MonthlyReport { month: string; bible_studies: number | null; sent_at: string | null }

/** month 用該月 1 日，例如 2026-11-01 */
export async function getReport(month: string): Promise<MonthlyReport | null> {
  const { data, error } = await supabase
    .from('monthly_reports')
    .select('month, bible_studies, sent_at')
    .eq('month', month)
    .maybeSingle()
  if (error) throw error
  return (data as MonthlyReport | null) ?? null
}

export async function saveReport(r: MonthlyReport): Promise<void> {
  const { error } = await supabase.from('monthly_reports').upsert(r, { onConflict: 'user_id,month' })
  if (error) throw error
}
