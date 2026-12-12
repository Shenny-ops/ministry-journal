import { useCallback, useEffect, useState } from 'react'
import { listEntries, type Entry } from '../data/entries'
import { friendlyError } from '../lib/errors'
import type { Category } from '../lib/categories'

/** 讀取某段日期的紀錄；version 改變（新增／修改／刪除後）就重新讀取 */
export function useEntries(from: string, to: string, version: number) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setLoading(true)
    try { setEntries(await listEntries(from, to)); setError(null) }
    catch (e) { setError(friendlyError(e)) }
    finally { setLoading(false) }
  }, [from, to])
  useEffect(() => { load() }, [load, version])
  return { entries, loading, error, reload: load }
}

/** 依類別和是否為規劃，加總每天的分鐘數 */
export function sumByDate(entries: Entry[], category: Category = 'ministry', planned = false): Map<string, number> {
  const map = new Map<string, number>()
  const ok = (e: Entry) => e.planned === planned && e.category === category
  for (const e of entries) if (ok(e)) map.set(e.entry_date, (map.get(e.entry_date) ?? 0) + e.duration_minutes)
  return map
}
