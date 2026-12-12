// 預覽用假 Supabase：資料只在記憶體裡
type Row = Record<string, any>
const mode = location.hash.replace('#', '') || 'home'
const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return key(d) }

const db: Record<string, Row[]> = { ministry_entries: [], service_year_goals: [], monthly_reports: [], profiles: [{ id: 'preview-user', display_name: '', last_backup_at: null, created_at: new Date(Date.now() - 400 * 864e5).toISOString() }] }
const ahead = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return key(d) }
if (mode !== 'empty') {
  const notes = ['上午挨家挨戶', '下午續訪', '公共見證', '', '電話見證', '寫信']
  let seq = 0
  const add = (daysAgo: number, min: number, note = '', category = 'ministry') => db.ministry_entries.push({ category,
    id: crypto.randomUUID(), entry_date: ago(daysAgo), duration_minutes: min, notes: note || null, planned: false,
    created_at: new Date(Date.now() - daysAgo * 864e5 + seq++ * 1000).toISOString(),
  })
  add(0, 90, '上午挨家挨戶')
  const plan = (k: string, min: number, note: string) => db.ministry_entries.push({ id: crypto.randomUUID(), entry_date: k, duration_minutes: min, notes: note, planned: true, category: 'ministry', created_at: new Date().toISOString() })
  plan(ahead(1), 120, '上午挨家挨戶'); plan(ahead(4), 90, '公共見證'); plan(ahead(7), 120, '上午挨家挨戶'); plan(ahead(8), 60, '續訪'); plan(ahead(11), 120, '上午挨家挨戶')
  add(1, 60, '公共見證'); add(1, 45, '下午續訪'); add(3, 180, '翻譯部門', 'bethel'); add(9, 240, '王國聚會所建築工程', 'other')
  for (let i = 14; i < 100; i += 14) add(i, 240, '伯特利', 'bethel')
  for (let i = 3; i < 400; i++) {
    const r = (i * 7919) % 13
    if (r < 4) add(i, [60, 90, 120, 45, 150][r % 5], notes[i % notes.length])
    if (r === 1) add(i, 30, '下午續訪')
  }
}

let session: any = mode === 'auth' ? null : { user: { id: 'preview-user', email: 'shenny@example.com' } }
const listeners: ((e: string, s: any) => void)[] = []

class Q implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = []
  private orders: [string, boolean][] = []
  private lim = Infinity
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private one = false
  private payload: any
  constructor(private table: string) { db[table] ??= [] }
  select() { return this }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this }
  private keys: string[] = []
  upsert(p: any, o?: { onConflict?: string }) { this.op = 'upsert'; this.payload = p; this.keys = (o?.onConflict ?? '').split(',').filter(k => k && k !== 'user_id'); return this }
  maybeSingle() { this.one = true; return this }
  update(p: any) { this.op = 'update'; this.payload = p; return this }
  delete() { this.op = 'delete'; return this }
  eq(c: string, v: any) { this.filters.push(r => r[c] === v); return this }
  gte(c: string, v: any) { this.filters.push(r => r[c] >= v); return this }
  lte(c: string, v: any) { this.filters.push(r => r[c] <= v); return this }
  order(c: string, o?: { ascending?: boolean }) { this.orders.push([c, o?.ascending !== false]); return this }
  limit(n: number) { this.lim = n; return this }
  private off = 0
  range(a: number, b: number) { this.off = a; this.lim = b - a + 1; return this }
  single() { return this }
  private run() {
    const rows = db[this.table]
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload]
      for (const p of list) {
        if (p.id && rows.some(r => r.id === p.id)) return { data: null, error: { code: '23505', message: 'duplicate' } }
        if (this.table === 'ministry_entries' && !(p.duration_minutes > 0)) return { data: null, error: { code: '23514', message: 'check' } }
      }
      list.forEach(p => rows.push({ ...p, created_at: new Date().toISOString() })); return { data: null, error: null }
    }
    if (this.op === 'upsert') {
      const ex = rows.find(r => this.keys.every(k => r[k] === this.payload[k]))
      if (ex) Object.assign(ex, this.payload); else rows.push({ ...this.payload })
      return { data: null, error: null }
    }
    const hit = rows.filter(r => this.filters.every(f => f(r)))
    if (this.op === 'update') { hit.forEach(r => Object.assign(r, this.payload)); return { data: null, error: null } }
    if (this.op === 'delete') { db[this.table] = rows.filter(r => !hit.includes(r)); return { data: null, error: null } }
    const sorted = [...hit].sort((a, b) => { for (const [c, asc] of this.orders) { if (a[c] < b[c]) return asc ? -1 : 1; if (a[c] > b[c]) return asc ? 1 : -1 } return 0 })
    const out = sorted.slice(this.off, this.off + this.lim).map(r => ({ ...r }))
    return { data: this.one ? (out[0] ?? null) : out, error: null }
  }
  then<T1, T2>(ok?: (v: any) => T1, bad?: (e: any) => T2) {
    return new Promise(res => setTimeout(() => res(this.run()), 120)).then(ok, bad)
  }
}

export function createClient(..._args: any[]) {
  return {
    from: (t: string) => new Q(t),
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (cb: any) => { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } } },
      signInWithPassword: async ({ email }: any) => { session = { user: { id: 'preview-user', email } }; listeners.forEach(l => l('SIGNED_IN', session)); return { error: null } },
      signOut: async () => { session = null; listeners.forEach(l => l('SIGNED_OUT', null)); return { error: null } },
    },
  }
}
export type Session = any
