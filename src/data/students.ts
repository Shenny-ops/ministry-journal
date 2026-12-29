import { supabase } from '../lib/supabase'
import { createContact, updateContact, type Contact, type ContactInput, type ContactStatus } from './contacts'

export type StudentStatus = 'active' | 'paused' | 'ended'
export const STUDENT_STATUS: { id: StudentStatus; label: string }[] = [
  { id: 'active', label: '進行中' },
  { id: 'paused', label: '暫停' },
  { id: 'ended', label: '已結束' },
]
export const studentStatusLabel = (s: StudentStatus) => STUDENT_STATUS.find(x => x.id === s)?.label ?? ''

/** 學生的姓名、地址、電話存在 contacts（續訪對象）上，轉換時不會重複建立聯絡人 */
export interface Student {
  id: string
  contact_id: string
  start_date: string
  study_material: string | null
  current_progress: string | null
  frequency: string | null
  notes: string | null
  status: StudentStatus
  next_session_date: string | null
  skip_dates: string[] | null
  /** 手動加排的上課日（時間不固定的學生） */
  extra_dates: string[] | null
  created_at: string
  contact?: { name: string; area: string | null; address: string | null; phone: string | null; status: ContactStatus }
  last_session_date?: string | null
}
export interface Session {
  id: string
  student_id: string
  session_date: string
  material: string | null
  content: string | null
  progress: string | null
  notes: string | null
  created_at: string
}

const SCOLS = 'id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates, extra_dates, created_at'
const XCOLS = 'id, student_id, session_date, material, content, progress, notes, created_at'

export type StudentInput = Pick<Student, 'start_date' | 'study_material' | 'current_progress' | 'frequency' | 'notes' | 'status' | 'next_session_date'>
export type SessionInput = Pick<Session, 'session_date' | 'material' | 'content' | 'progress' | 'notes'>

/**
 * 一個人只在一個地方管理：
 * - 沒有學生資料 → 續訪
 * - 有學生資料 → 聖經學生（不出現在續訪名單、續訪點點、排程的續訪欄）
 * - 課程已結束、又按了「轉回續訪」（續訪狀態不是已結束）→ 回到續訪
 */
export function inVisitList(c: Pick<Contact, 'status'>, s: Pick<Student, 'status'> | null | undefined): boolean {
  return !s || (s.status === 'ended' && c.status !== 'completed')
}

/** 課程狀態改變時，續訪狀態跟著一起改（先改續訪再改學生，中途斷線也不會重複出現在兩邊） */
export async function syncVisitStatus(contactId: string, from: StudentStatus, to: StudentStatus): Promise<void> {
  if (from === to) return
  if (to === 'ended') await updateContact(contactId, { status: 'completed', next_visit_date: null })
  else if (from === 'ended') await updateContact(contactId, { status: 'active', next_visit_date: null })
}

/** 轉回續訪：課程標成已結束，人回到續訪名單；課程紀錄都保留 */
export async function moveBackToVisits(s: Pick<Student, 'id' | 'contact_id'>): Promise<void> {
  await updateContact(s.contact_id, { status: 'active', next_visit_date: null })
  await updateStudent(s.id, { status: 'ended', next_session_date: null })
}

/** 轉回續訪之後，又重新開始上課 */
export async function resumeStudy(s: Pick<Student, 'id' | 'contact_id'>): Promise<void> {
  await syncVisitStatus(s.contact_id, 'ended', 'active')
  await updateStudent(s.id, { status: 'active' })
}

/**
 * 舊資料整理：0.15.0 之前把課程設成已結束時，續訪不會跟著結束。
 * 只處理那之前的資料（改過一次後 updated_at 就會更新，不會再動到），之後按「轉回續訪」的人不受影響。
 */
const SYNC_CUTOFF = '2026-12-29T17:53:00Z'
export async function fixOldEndedStudents(): Promise<boolean> {
  const { data, error } = await supabase.from('bible_students').select('contact_id').eq('status', 'ended').lt('updated_at', SYNC_CUTOFF)
  if (error) throw error
  const ids = ((data ?? []) as { contact_id: string }[]).map(r => r.contact_id)
  if (!ids.length) return false
  const r = await supabase.from('contacts').update({ status: 'completed' }).in('id', ids).in('status', ['active', 'paused']).lt('updated_at', SYNC_CUTOFF)
  if (r.error) throw r.error
  return true
}

export async function listStudents(): Promise<Student[]> {
  const [s, c, x] = await Promise.all([
    supabase.from('bible_students').select(SCOLS),
    supabase.from('contacts').select('id, name, area, address, phone, status'),
    supabase.from('study_sessions').select('student_id, session_date').order('session_date', { ascending: false }),
  ])
  for (const r of [s, c, x]) if (r.error) throw r.error
  const contacts = new Map(((c.data ?? []) as { id: string; name: string; area: string | null; address: string | null; phone: string | null; status: ContactStatus }[]).map(r => [r.id, r]))
  const last = new Map<string, string>()
  for (const r of (x.data ?? []) as { student_id: string; session_date: string }[]) if (!last.has(r.student_id)) last.set(r.student_id, r.session_date)
  return ((s.data ?? []) as Student[]).map(st => ({ ...st, contact: contacts.get(st.contact_id), last_session_date: last.get(st.id) ?? null }))
}

export async function getStudentByContact(contactId: string): Promise<Student | null> {
  const { data, error } = await supabase.from('bible_students').select(SCOLS).eq('contact_id', contactId).maybeSingle()
  if (error) throw error
  return (data as Student | null) ?? null
}

export async function listDueStudents(date: string): Promise<Student[]> {
  const all = await listStudents()
  return all.filter(s => s.status === 'active' && s.next_session_date === date)
}

/** 從續訪轉成學生：只新增學生資料，續訪對象與探訪紀錄都保留 */
export async function createStudentFromContact(id: string, contactId: string, input: StudentInput): Promise<void> {
  const { error } = await supabase.from('bible_students').insert({ id, contact_id: contactId, ...input })
  if (error && error.code !== '23505') throw error
}

/** 直接新增新的學生：先建立聯絡人，再建立學生資料 */
export async function createStudentWithContact(id: string, contactId: string, contact: ContactInput, input: StudentInput): Promise<void> {
  await createContact(contactId, contact)
  await createStudentFromContact(id, contactId, input)
}

export async function updateStudent(id: string, patch: Partial<StudentInput>): Promise<void> {
  const { error } = await supabase.from('bible_students').update(patch).eq('id', id)
  if (error) throw error
}
/** 請假（跳過某一次）或取消請假；順便清掉兩個月以前的舊請假日 */
export async function setSkip(s: Student, date: string, skipped: boolean): Promise<string[]> {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  const old = `${cutoff.getFullYear()}-${pad(cutoff.getMonth() + 1)}-${pad(cutoff.getDate())}`
  const set = new Set((s.skip_dates ?? []).filter(d => d >= old))
  if (skipped) set.add(date); else set.delete(date)
  const next = [...set].sort()
  const { error } = await supabase.from('bible_students').update({ skip_dates: next }).eq('id', s.id)
  if (error) throw error
  return next
}

/** 在某天加排或取消加排一次上課；順便清掉已經過去的日子 */
export async function setExtra(s: Student, date: string, on: boolean): Promise<string[]> {
  const pad = (n: number) => String(n).padStart(2, '0')
  const d = new Date()
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const set = new Set((s.extra_dates ?? []).filter(x => x >= today))
  if (on) set.add(date); else set.delete(date)
  const next = [...set].sort()
  // 加排的日子如果之前被標成請假，順便取消請假
  const skips = on ? (s.skip_dates ?? []).filter(x => x !== date) : (s.skip_dates ?? [])
  const { error } = await supabase.from('bible_students').update({ extra_dates: next, skip_dates: skips }).eq('id', s.id)
  if (error) throw error
  return next
}

/**
 * 改期：
 * - once：只改這一次（原本那天標成請假，新的日子加排），之後照原本節奏
 * - all：這次和之後都改（從新日子開始照同樣頻率重新排；原本節奏之後的請假日一併清掉）
 */
export async function moveSession(s: Student, from: string, to: string, mode: 'once' | 'all'): Promise<Pick<Student, 'skip_dates' | 'extra_dates' | 'next_session_date'>> {
  let patch: Pick<Student, 'skip_dates' | 'extra_dates' | 'next_session_date'>
  if (mode === 'once') {
    patch = {
      skip_dates: [...new Set([...(s.skip_dates ?? []).filter(d => d !== to), from])].sort(),
      extra_dates: [...new Set([...(s.extra_dates ?? []).filter(d => d !== from), to])].sort(),
      next_session_date: s.next_session_date,
    }
  } else {
    patch = {
      skip_dates: (s.skip_dates ?? []).filter(d => d < from),
      extra_dates: (s.extra_dates ?? []).filter(d => d !== from && d !== to),
      next_session_date: to,
    }
  }
  const { error } = await supabase.from('bible_students').update(patch).eq('id', s.id)
  if (error) throw error
  return patch
}

export async function deleteStudent(id: string): Promise<void> {
  const { error } = await supabase.from('bible_students').delete().eq('id', id)
  if (error) throw error
}

export async function listSessions(studentId: string): Promise<Session[]> {
  const { data, error } = await supabase.from('study_sessions').select(XCOLS).eq('student_id', studentId)
    .order('session_date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Session[]
}
export async function createSession(id: string, studentId: string, input: SessionInput): Promise<void> {
  const { error } = await supabase.from('study_sessions').insert({ id, student_id: studentId, ...input })
  if (error && error.code !== '23505') throw error
}
export async function updateSession(id: string, patch: Partial<SessionInput>): Promise<void> {
  const { error } = await supabase.from('study_sessions').update(patch).eq('id', id)
  if (error) throw error
}
export async function deleteSession(id: string): Promise<void> {
  const { error } = await supabase.from('study_sessions').delete().eq('id', id)
  if (error) throw error
}

/** 某個月有上課的學生數（報告上的「聖經學生」自動帶入這個數字） */
export async function countStudiesInMonth(first: string, last: string): Promise<number> {
  const { data, error } = await supabase.from('study_sessions').select('student_id').gte('session_date', first).lte('session_date', last)
  if (error) throw error
  return new Set(((data ?? []) as { student_id: string }[]).map(r => r.student_id)).size
}
