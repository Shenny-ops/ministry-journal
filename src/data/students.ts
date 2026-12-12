import { supabase } from '../lib/supabase'
import { createContact, type ContactInput } from './contacts'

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
  contact?: { name: string; area: string | null; address: string | null; phone: string | null }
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

export async function listStudents(): Promise<Student[]> {
  const [s, c, x] = await Promise.all([
    supabase.from('bible_students').select(SCOLS),
    supabase.from('contacts').select('id, name, area, address, phone'),
    supabase.from('study_sessions').select('student_id, session_date').order('session_date', { ascending: false }),
  ])
  for (const r of [s, c, x]) if (r.error) throw r.error
  const contacts = new Map(((c.data ?? []) as { id: string; name: string; area: string | null; address: string | null; phone: string | null }[]).map(r => [r.id, r]))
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
