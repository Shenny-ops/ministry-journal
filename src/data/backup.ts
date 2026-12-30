import { supabase } from '../lib/supabase'
import { normalizeCategory } from '../lib/categories'
import { isMissingTable } from './places'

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
export interface BackupGoalChange { from_month: string; month_hours: number; include_credit: boolean }
export interface BackupGoal { service_year: number; goal_hours: number; include_credit: boolean }
export interface BackupReport { month: string; bible_studies: number; sent_at: string | null }
export interface BackupContact { id: string; name: string; address: string | null; area: string | null; phone: string | null; notes: string | null; status: string; first_contact_date: string | null; next_visit_date: string | null; lat: number | null; lng: number | null; geo_source?: string | null; interest?: number }
export interface BackupVisit { id: string; contact_id: string; visit_date: string; discussion: string | null; scripture: string | null; reaction: string | null; follow_up_plan: string | null; not_home?: boolean; qualities?: string | null }
export interface BackupStudent { id: string; contact_id: string; start_date: string; study_material: string | null; current_progress: string | null; frequency: string | null; notes: string | null; status: string; next_session_date: string | null; skip_dates?: string[] | null; extra_dates?: string[] | null }
export interface BackupSession { id: string; student_id: string; session_date: string; material: string | null; content: string | null; progress: string | null; notes: string | null }
export interface BackupPlace { entry_id: string; place: string; lat: number | null; lng: number | null; geo_source: string | null; before_ids: string[]; fixed_order: string[] }
export interface Backup {
  app: 'ministry-journal'
  version: 1
  exported_at: string
  profile: { display_name: string | null }
  ministry_entries: BackupEntry[]
  service_year_goals: BackupGoal[]
  monthly_reports: BackupReport[]
  contacts: BackupContact[]
  contact_visits: BackupVisit[]
  bible_students: BackupStudent[]
  study_sessions: BackupSession[]
  entry_places: BackupPlace[]
  goal_changes: BackupGoalChange[]
}

export async function buildBackup(): Promise<Backup> {
  const [profile, entries, goals, reports, contacts, visits, students, sessions, places, changes] = await Promise.all([
    supabase.from('profiles').select('display_name').maybeSingle(),
    readAll<BackupEntry>('ministry_entries', 'id, entry_date, duration_minutes, notes, planned, category, created_at', 'entry_date'),
    readAll<BackupGoal>('service_year_goals', 'service_year, goal_hours, include_credit', 'service_year'),
    readAll<BackupReport>('monthly_reports', 'month, bible_studies, sent_at', 'month'),
    readAll<BackupContact>('contacts', 'id, name, address, area, phone, notes, status, interest, first_contact_date, next_visit_date, lat, lng, geo_source', 'created_at'),
    readAll<BackupVisit>('contact_visits', 'id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home, qualities', 'visit_date'),
    readAll<BackupStudent>('bible_students', 'id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates, extra_dates', 'created_at'),
    readAll<BackupSession>('study_sessions', 'id, student_id, session_date, material, content, progress, notes', 'session_date'),
    // 還沒執行 012 SQL 時沒有這張表，備份照常進行
    readAll<BackupPlace>('entry_places', 'entry_id, place, lat, lng, geo_source, before_ids, fixed_order', 'created_at').catch(e => { if (isMissingTable(e)) return [] as BackupPlace[]; throw e }),
    readAll<BackupGoalChange>('goal_changes', 'from_month, month_hours, include_credit', 'from_month').catch(e => { if (isMissingTable(e)) return [] as BackupGoalChange[]; throw e }),
  ])
  if (profile.error) throw profile.error
  return {
    app: 'ministry-journal', version: 1, exported_at: new Date().toISOString(),
    profile: { display_name: (profile.data as { display_name: string | null } | null)?.display_name ?? null },
    ministry_entries: entries, service_year_goals: goals, monthly_reports: reports, contacts, contact_visits: visits, bible_students: students, study_sessions: sessions, entry_places: places, goal_changes: changes,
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

const CAT: Record<string, string> = { ministry: '傳道', bethel: '其他服務（折抵）', other: '其他服務（折抵）', leave: '休假' }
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
  b.service_year_goals ??= []; b.monthly_reports ??= []; b.contacts ??= []; b.contact_visits ??= []; b.bible_students ??= []; b.study_sessions ??= []; b.entry_places ??= []; b.goal_changes ??= []
  return b
}

export interface RestorePlan {
  entries: BackupEntry[]
  goals: BackupGoal[]
  reports: BackupReport[]
  contacts: BackupContact[]
  visits: BackupVisit[]
  students: BackupStudent[]
  sessions: BackupSession[]
  places: BackupPlace[]
  changes: BackupGoalChange[]
  existing: { entries: number; goals: number; reports: number; contacts: number }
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
  const cids = new Set(now.contacts.map(c => c.id))
  const vids = new Set(now.contact_visits.map(v => v.id))
  const contacts = b.contacts.filter(c => !cids.has(c.id))
  const known = new Set([...cids, ...contacts.map(c => c.id)])
  const visits = b.contact_visits.filter(v => !vids.has(v.id) && known.has(v.contact_id))
  const sids = new Set(now.bible_students.map(x => x.id))
  const studentContacts = new Set(now.bible_students.map(x => x.contact_id))
  const students = b.bible_students.filter(x => !sids.has(x.id) && !studentContacts.has(x.contact_id) && known.has(x.contact_id))
  const knownS = new Set([...sids, ...students.map(x => x.id)])
  const xids = new Set(now.study_sessions.map(x => x.id))
  const sessions = b.study_sessions.filter(x => !xids.has(x.id) && knownS.has(x.student_id))
  const gm = new Set(now.goal_changes.map(c => c.from_month))
  const changes = b.goal_changes.filter(c => !gm.has(c.from_month))
  const pids = new Set(now.entry_places.map(x => x.entry_id))
  const knownE = new Set([...ids, ...entries.map(e => e.id)])
  const places = b.entry_places.filter(x => !pids.has(x.entry_id) && knownE.has(x.entry_id))
  return {
    entries, goals, reports, contacts, visits, students, sessions, places, changes,
    existing: { entries: b.ministry_entries.length - entries.length, goals: b.service_year_goals.length - goals.length, reports: b.monthly_reports.length - reports.length, contacts: b.contacts.length - contacts.length },
    name: !now.profile.display_name && b.profile?.display_name ? b.profile.display_name : null,
  }
}

export async function applyRestore(p: RestorePlan, userId: string): Promise<void> {
  // 用目前登入者的權限寫入；user_id 由資料庫自動帶入
  for (let i = 0; i < p.entries.length; i += 500) {
    const chunk = p.entries.slice(i, i + 500).map(({ id, entry_date, duration_minutes, notes, planned, category }) => ({ id, entry_date, duration_minutes, notes, planned, category: normalizeCategory(category) }))
    const { error } = await supabase.from('ministry_entries').insert(chunk)
    if (error && error.code !== '23505') throw error
  }
  if (p.goals.length) {
    const { error } = await supabase.from('service_year_goals').insert(p.goals.map(({ service_year, goal_hours, include_credit }) => ({ service_year, goal_hours, include_credit })))
    if (error && error.code !== '23505') throw error
  }
  if (p.changes.length) {
    const { error } = await supabase.from('goal_changes').insert(p.changes.map(({ from_month, month_hours, include_credit }) => ({ from_month, month_hours, include_credit })))
    if (error && error.code !== '23505') throw error
  }
  if (p.reports.length) {
    const { error } = await supabase.from('monthly_reports').insert(p.reports.map(({ month, bible_studies, sent_at }) => ({ month, bible_studies, sent_at })))
    if (error && error.code !== '23505') throw error
  }
  // 先還原續訪對象，再還原探訪紀錄（探訪要掛在對象底下）
  for (let i = 0; i < p.contacts.length; i += 500) {
    const { error } = await supabase.from('contacts').insert(p.contacts.slice(i, i + 500).map(({ id, name, address, area, phone, notes, status, interest, first_contact_date, next_visit_date, lat, lng, geo_source }) => ({ id, name, address, area, phone, notes, status, interest: interest ?? 0, first_contact_date, next_visit_date, lat, lng, geo_source: geo_source ?? (lat != null ? 'gps' : null) })))
    if (error && error.code !== '23505') throw error
  }
  for (let i = 0; i < p.visits.length; i += 500) {
    const { error } = await supabase.from('contact_visits').insert(p.visits.slice(i, i + 500).map(({ id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home, qualities }) => ({ id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home: not_home ?? false, qualities: qualities ?? null })))
    if (error && error.code !== '23505') throw error
  }
  for (let i = 0; i < p.students.length; i += 500) {
    const { error } = await supabase.from('bible_students').insert(p.students.slice(i, i + 500).map(({ id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates, extra_dates }) => ({ id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates: skip_dates ?? [], extra_dates: extra_dates ?? [] })))
    if (error && error.code !== '23505') throw error
  }
  for (let i = 0; i < p.sessions.length; i += 500) {
    const { error } = await supabase.from('study_sessions').insert(p.sessions.slice(i, i + 500).map(({ id, student_id, session_date, material, content, progress, notes }) => ({ id, student_id, session_date, material, content, progress, notes })))
    if (error && error.code !== '23505') throw error
  }
  for (let i = 0; i < p.places.length; i += 500) {
    const { error } = await supabase.from('entry_places').insert(p.places.slice(i, i + 500).map(({ entry_id, place, lat, lng, geo_source, before_ids, fixed_order }) => ({ entry_id, place, lat, lng, geo_source, before_ids: before_ids ?? [], fixed_order: fixed_order ?? [] })))
    if (error && error.code !== '23505') throw error
  }
  if (p.name) {
    const { error } = await supabase.from('profiles').update({ display_name: p.name }).eq('id', userId)
    if (error) throw error
  }
}
