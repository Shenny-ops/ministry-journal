import { supabase } from '../lib/supabase'

const PAGE = 1000

/** 分頁讀完整張表（RLS 只會回傳自己的資料） */
async function readAll<T>(table: string, cols: string, order: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(cols).order(order, { ascending: true }).range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...((data ?? []) as T[]))
    if (!data || data.length < PAGE) return out
  }
}

export interface BackupEntry { id: string; entry_date: string; duration_minutes: number; notes: string | null; planned: boolean; category: string; created_at?: string }
export interface BackupGoal { service_year: number; goal_hours: number; include_credit: boolean }
export interface BackupReport { month: string; bible_studies: number; sent_at: string | null }
export interface Backup {
  app: 'ministry-journal'
  version: 1
  exported_at: string
  profile: { display_name: string | null }
  ministry_entries: BackupEntry[]
  service_year_goals: BackupGoal[]
  monthly_reports: BackupReport[]
}

export async function buildBackup(): Promise<Backup> {
  const [profile, entries, goals, reports] = await Promise.all([
    supabase.from('profiles').select('display_name').maybeSingle(),
    readAll<BackupEntry>('ministry_entries', 'id, entry_date, duration_minutes, notes, planned, category, created_at', 'entry_date'),
    readAll<BackupGoal>('service_year_goals', 'service_year, goal_hours, include_credit', 'service_year'),
    readAll<BackupReport>('monthly_reports', 'month, bible_studies, sent_at', 'month'),
  ])
  if (profile.error) throw profile.error
  return {
    app: 'ministry-journal', version: 1, exported_at: new Date().toISOString(),
    profile: { display_name: (profile.data as { display_name: string | null } | null)?.display_name ?? null },
    ministry_entries: entries, service_year_goals: goals, monthly_reports: reports,
  }
}

export async function markBackedUp(userId: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ last_backup_at: new Date().toISOString() }).eq('id', userId)
  if (error) throw error
}

export async function getBackupStatus(): Promise<{ last: string | null; since: string | null }> {
  const { data, error } = await supabase.from('profiles').select('last_backup_at, created_at').maybeSingle()
  if (error) throw error
  const d = data as { last_backup_at: string | null; created_at: string } | null
  return { last: d?.last_backup_at ?? null, since: d?.created_at ?? null }
}

const CAT: Record<string, string> = { ministry: '傳道', bethel: '伯特利服務', other: '其他服務' }
export function entriesCsv(b: Backup): string {
  const esc = (v: string) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  const rows = [['日期', '類別', '分鐘', '小時', '狀態', '備註']]
  for (const e of b.ministry_entries) {
    rows.push([e.entry_date, CAT[e.category] ?? e.category, String(e.duration_minutes), (e.duration_minutes / 60).toFixed(2), e.planned ? '規劃' : '已完成', e.notes ?? ''])
  }
  return '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n') // 加 BOM，Excel 才不會亂碼
}

/** 檢查備份檔格式，不對就丟出中文錯誤 */
export function parseBackup(text: string): Backup {
  let b: Backup
  try { b = JSON.parse(text) } catch { throw new Error('這不是傳道手帳的備份檔（無法讀取）') }
  if (b?.app !== 'ministry-journal' || !Array.isArray(b.ministry_entries)) throw new Error('這不是傳道手帳的備份檔')
  b.service_year_goals ??= []; b.monthly_reports ??= []
  return b
}

export interface RestorePlan {
  entries: BackupEntry[]
  goals: BackupGoal[]
  reports: BackupReport[]
  existing: { entries: number; goals: number; reports: number }
  name: string | null
}

/** 合併模式：只找出目前沒有的資料，不刪除、不修改既有資料 */
export async function planRestore(b: Backup): Promise<RestorePlan> {
  const now = await buildBackup()
  const ids = new Set(now.ministry_entries.map(e => e.id))
  const years = new Set(now.service_year_goals.map(g => g.service_year))
  const months = new Set(now.monthly_reports.map(r => r.month))
  const entries = b.ministry_entries.filter(e => !ids.has(e.id))
  const goals = b.service_year_goals.filter(g => !years.has(g.service_year))
  const reports = b.monthly_reports.filter(r => !months.has(r.month))
  return {
    entries, goals, reports,
    existing: { entries: b.ministry_entries.length - entries.length, goals: b.service_year_goals.length - goals.length, reports: b.monthly_reports.length - reports.length },
    name: !now.profile.display_name && b.profile?.display_name ? b.profile.display_name : null,
  }
}

export async function applyRestore(p: RestorePlan, userId: string): Promise<void> {
  // 用目前登入者的權限寫入；user_id 由資料庫自動帶入
  for (let i = 0; i < p.entries.length; i += 500) {
    const chunk = p.entries.slice(i, i + 500).map(({ id, entry_date, duration_minutes, notes, planned, category }) => ({ id, entry_date, duration_minutes, notes, planned, category }))
    const { error } = await supabase.from('ministry_entries').insert(chunk)
    if (error && error.code !== '23505') throw error
  }
  if (p.goals.length) {
    const { error } = await supabase.from('service_year_goals').insert(p.goals.map(({ service_year, goal_hours, include_credit }) => ({ service_year, goal_hours, include_credit })))
    if (error && error.code !== '23505') throw error
  }
  if (p.reports.length) {
    const { error } = await supabase.from('monthly_reports').insert(p.reports.map(({ month, bible_studies, sent_at }) => ({ month, bible_studies, sent_at })))
    if (error && error.code !== '23505') throw error
  }
  if (p.name) {
    const { error } = await supabase.from('profiles').update({ display_name: p.name }).eq('id', userId)
    if (error) throw error
  }
}
