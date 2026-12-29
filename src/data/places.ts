import { supabase } from '../lib/supabase'
import { geocode } from '../lib/geocode'
import { parseArea, type LatLng } from '../lib/geo'

/** 傳道地點：跟著某一筆傳道時間（或規劃） */
export interface EntryPlace {
  entry_id: string
  place: string
  lat: number | null
  lng: number | null
  geo_source: 'gps' | 'address' | null
  /** 傳道前先去的人（續訪對象 id），其他排在這天的都算傳道後 */
  before_ids: string[]
  /** 自己排過的順序；空的代表自動排 */
  fixed_order: string[]
}
export type PlaceGeo = Pick<EntryPlace, 'lat' | 'lng' | 'geo_source'>
const COLS = 'entry_id, place, lat, lng, geo_source, before_ids, fixed_order'

/** 還沒執行 012 SQL */
export const isMissingTable = (e: unknown) => ['42P01', 'PGRST205'].includes((e as { code?: string } | null)?.code ?? '')

/** 最近更新的在前面；用來對應每一筆時間，也拿來當「最近去過的地點」 */
export async function listPlaces(): Promise<EntryPlace[]> {
  const { data, error } = await supabase.from('entry_places').select(COLS).order('updated_at', { ascending: false }).limit(1000)
  if (error) throw error
  return ((data ?? []) as EntryPlace[]).map(p => ({ ...p, before_ids: p.before_ids ?? [], fixed_order: p.fixed_order ?? [] }))
}

export async function savePlace(entryId: string, place: string, geo: PlaceGeo): Promise<void> {
  const row = { place, ...geo }
  const { error } = await supabase.from('entry_places').insert({ entry_id: entryId, ...row })
  if (error && error.code !== '23505') throw error
  if (error) {
    const r = await supabase.from('entry_places').update(row).eq('entry_id', entryId)
    if (r.error) throw r.error
  }
}
export async function updatePlace(entryId: string, patch: Partial<Pick<EntryPlace, 'before_ids' | 'fixed_order'>>): Promise<void> {
  const { error } = await supabase.from('entry_places').update(patch).eq('entry_id', entryId)
  if (error) throw error
}
export async function removePlace(entryId: string): Promise<void> {
  const { error } = await supabase.from('entry_places').delete().eq('entry_id', entryId)
  if (error) throw error
}

/** 同一個地點（文字一樣）的每一筆都套用同一個位置 */
export async function shareGeo(place: string, geo: PlaceGeo): Promise<void> {
  const { error } = await supabase.from('entry_places').update({ ...geo }).eq('place', place)
  if (error) throw error
}
/** 用地點文字查大概的位置（只送出地點文字）；查不到回傳 false */
export async function locatePlace(place: string): Promise<boolean> {
  const r = await geocode(place.replace(/[（(][^）)]*[）)]/g, ''))
  if (!r) return false
  await shareGeo(place, { lat: r.lat, lng: r.lng, geo_source: 'address' })
  return true
}

export const placePos = (p: EntryPlace | null | undefined): LatLng | null => p && p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null
export const placeArea = (p: EntryPlace | null | undefined): string => p ? parseArea(p.place) : ''
