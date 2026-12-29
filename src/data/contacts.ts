import { supabase } from '../lib/supabase'
import { geocode } from '../lib/geocode'

export type ContactStatus = 'active' | 'paused' | 'completed'
export const STATUS: { id: ContactStatus; label: string }[] = [
  { id: 'active', label: '持續中' },
  { id: 'paused', label: '暫停' },
  { id: 'completed', label: '已結束' },
]
export const statusLabel = (s: ContactStatus) => STATUS.find(x => x.id === s)?.label ?? ''

export interface Contact {
  id: string
  name: string
  address: string | null
  area: string | null
  phone: string | null
  notes: string | null
  status: ContactStatus
  /** 興趣程度 0～5 顆星 */
  interest: number
  first_contact_date: string | null
  next_visit_date: string | null
  lat: number | null
  lng: number | null
  /** 位置來源：gps＝在門口記下（準）、address＝用地址估算（約略） */
  geo_source: 'gps' | 'address' | null
  created_at: string
  last_visit_date?: string | null
  /** 最近一次探訪是不是不在家 */
  last_not_home?: boolean
  /** 從探訪紀錄整理出來的美好特質（新的在前、不重複） */
  qualities?: string[]
}
export interface Visit {
  id: string
  contact_id: string
  visit_date: string
  discussion: string | null
  scripture: string | null
  reaction: string | null
  follow_up_plan: string | null
  /** 這次不在家 */
  not_home: boolean
  /** 觀察到對方的美好特質 */
  qualities: string | null
  created_at: string
}

const CCOLS = 'id, name, address, area, phone, notes, status, interest, first_contact_date, next_visit_date, lat, lng, geo_source, created_at'
const VCOLS = 'id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home, qualities, created_at'

/** 美好特質可以用頓號、逗號、空白或換行分開 */
export function splitQualities(s: string | null | undefined): string[] {
  return (s ?? '').split(/[、，,；;\s\n]+/).map(x => x.trim()).filter(Boolean)
}

export type ContactInput = Pick<Contact, 'name' | 'address' | 'area' | 'phone' | 'notes' | 'status' | 'first_contact_date' | 'next_visit_date'> & { interest?: number }
export type VisitInput = Pick<Visit, 'visit_date' | 'discussion' | 'scripture' | 'reaction' | 'follow_up_plan'> & { not_home?: boolean; qualities?: string | null }

/** 名單＋每個人的最後探訪日期 */
/** 比對同名用：「林小姐（早餐店）」「林小姐 早餐店」都當作「林小姐」 */
export function baseName(name: string): string {
  const s = name.normalize('NFKC').toLowerCase().replace(/\([^)]*\)?/g, ' ').trim()
  return /[\u3400-\u9fff]/.test(s) ? s.split(/[\s・·,、/_-]+/)[0] : s.replace(/\s+/g, ' ')
}

export async function listContacts(): Promise<Contact[]> {
  const [c, v] = await Promise.all([
    supabase.from('contacts').select(CCOLS).order('name'),
    supabase.from('contact_visits').select('contact_id, visit_date, not_home, qualities').order('visit_date', { ascending: false }).order('created_at', { ascending: false }),
  ])
  if (c.error) throw c.error
  if (v.error) throw v.error
  const last = new Map<string, { visit_date: string; not_home: boolean }>()
  const quals = new Map<string, string[]>()
  for (const r of (v.data ?? []) as { contact_id: string; visit_date: string; not_home: boolean; qualities: string | null }[]) {
    if (!last.has(r.contact_id)) last.set(r.contact_id, r)
    if (r.qualities) quals.set(r.contact_id, [...(quals.get(r.contact_id) ?? []), ...splitQualities(r.qualities)])
  }
  return ((c.data ?? []) as Contact[]).map(x => ({
    ...x, last_visit_date: last.get(x.id)?.visit_date ?? null, last_not_home: last.get(x.id)?.not_home ?? false,
    qualities: [...new Set(quals.get(x.id) ?? [])],
  }))
}

export async function listDueContacts(date: string): Promise<Contact[]> {
  const { data, error } = await supabase.from('contacts').select(CCOLS).eq('next_visit_date', date).eq('status', 'active').order('name')
  if (error) throw error
  return (data ?? []) as Contact[]
}

export async function createContact(id: string, input: ContactInput & { lat?: number | null; lng?: number | null; geo_source?: 'gps' | 'address' | null }): Promise<void> {
  const { error } = await supabase.from('contacts').insert({ id, ...input })
  if (error && error.code !== '23505') throw error
}
export async function updateContact(id: string, patch: Partial<ContactInput & { interest: number; lat: number | null; lng: number | null; geo_source: 'gps' | 'address' | null }>): Promise<void> {
  const { error } = await supabase.from('contacts').update(patch).eq('id', id)
  if (error) throw error
}
/** 用地址估算位置並存起來（只有使用者同意過才會呼叫） */
export async function geocodeContact(id: string, address: string): Promise<boolean> {
  const r = await geocode(address)
  if (!r) return false
  await updateContact(id, { lat: r.lat, lng: r.lng, geo_source: 'address' })
  return true
}

export async function deleteContact(id: string): Promise<void> {
  const { error } = await supabase.from('contacts').delete().eq('id', id)
  if (error) throw error
}

export async function listVisits(contactId: string): Promise<Visit[]> {
  const { data, error } = await supabase.from('contact_visits').select(VCOLS).eq('contact_id', contactId)
    .order('visit_date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Visit[]
}
export async function createVisit(id: string, contactId: string, input: VisitInput): Promise<void> {
  const { error } = await supabase.from('contact_visits').insert({ id, contact_id: contactId, ...input })
  if (error && error.code !== '23505') throw error
}
export async function updateVisit(id: string, patch: Partial<VisitInput>): Promise<void> {
  const { error } = await supabase.from('contact_visits').update(patch).eq('id', id)
  if (error) throw error
}
export async function deleteVisit(id: string): Promise<void> {
  const { error } = await supabase.from('contact_visits').delete().eq('id', id)
  if (error) throw error
}
