import { supabase } from '../lib/supabase'
import { normalizeCategory, type Category } from '../lib/categories'

export interface Entry {
  id: string
  entry_date: string
  duration_minutes: number
  notes: string | null
  planned: boolean
  category: Category
  created_at: string
}

const COLS = 'id, entry_date, duration_minutes, notes, planned, category, created_at'
/** 舊的伯特利服務資料一律顯示成其他服務 */
const fix = (data: unknown): Entry[] => ((data ?? []) as Entry[]).map(e => ({ ...e, category: normalizeCategory(e.category) }))

export async function listEntries(from: string, to: string): Promise<Entry[]> {
  const { data, error } = await supabase
    .from('ministry_entries')
    .select(COLS)
    .gte('entry_date', from)
    .lte('entry_date', to)
    .order('entry_date', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return fix(data)
}

export async function listRecent(limit = 8): Promise<Entry[]> {
  const { data, error } = await supabase
    .from('ministry_entries')
    .select(COLS)
    .eq('planned', false)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return fix(data)
}

/** 日子已經到了（今天或以前）但還沒確認的規劃 */
export async function listPendingPlans(today: string): Promise<Entry[]> {
  const { data, error } = await supabase
    .from('ministry_entries')
    .select(COLS)
    .eq('planned', true)
    .lte('entry_date', today)
    .order('entry_date', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return fix(data)
}

/** id 由前端產生：同一筆重送時資料庫會擋下重複（23505），視為已成功，不會變成兩筆 */
export async function createEntry(input: { id: string; entry_date: string; duration_minutes: number; notes: string | null; planned: boolean; category: Category }): Promise<void> {
  const { error } = await supabase.from('ministry_entries').insert(input)
  if (error && error.code !== '23505') throw error
}

export async function updateEntry(id: string, patch: Partial<{ entry_date: string; duration_minutes: number; notes: string | null; planned: boolean; category: Category }>): Promise<void> {
  const { error } = await supabase.from('ministry_entries').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteEntry(id: string): Promise<void> {
  const { error } = await supabase.from('ministry_entries').delete().eq('id', id)
  if (error) throw error
}
