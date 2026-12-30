// 預覽用假 Supabase：資料只在記憶體裡
type Row = Record<string, any>
const mode = location.hash.replace('#', '') || 'home'
const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return key(d) }

const db: Record<string, Row[]> = { goal_changes: [], entry_places: [], bible_students: [], study_sessions: [], contacts: [], contact_visits: [], ministry_entries: [], service_year_goals: [], monthly_reports: [], profiles: [{ id: 'preview-user', display_name: '', last_backup_at: null, created_at: new Date(Date.now() - 400 * 864e5).toISOString() }] }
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
  plan(ago(1), 90, '上午挨家挨戶'); plan(ago(0), 60, '公共見證'); plan(ahead(1), 120, '上午挨家挨戶'); plan(ahead(4), 90, '公共見證'); plan(ahead(7), 120, '上午挨家挨戶'); plan(ahead(8), 60, '續訪'); plan(ahead(11), 120, '上午挨家挨戶')
  // 傳道地點：明天和四天後的規劃（虛構地址）
  const P = (k: string, place: string, lat: number | null, lng: number | null) => { const e = db.ministry_entries.find(x => x.entry_date === k && x.planned); if (e) db.entry_places.push({ entry_id: e.id, place, lat, lng, geo_source: lat == null ? null : 'address', before_ids: [], fixed_order: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }) }
  P(ahead(1), '桃園市桃園區復興路 1 號（車站前）', 24.9894, 121.3137); P(ahead(4), '桃園市中壢區環北路 10 號', 24.9600, 121.2260)
  db.ministry_entries.push({ id: crypto.randomUUID(), entry_date: ahead(5), duration_minutes: 240, notes: '伯特利', planned: true, category: 'other', created_at: new Date().toISOString() })
  db.ministry_entries.push({ id: crypto.randomUUID(), entry_date: ahead(7), duration_minutes: 180, notes: '大會志工', planned: true, category: 'leave', created_at: new Date().toISOString() })
  add(1, 60, '公共見證'); add(1, 45, '下午續訪'); add(3, 180, '伯特利', 'other'); add(9, 240, '王國聚會所建築工程', 'other'); add(5, 480, '回老家', 'leave')
  for (let i = 14; i < 100; i += 14) add(i, 240, '伯特利', 'other')
  add(2, 120, '伯特利', 'other')
  for (let i = 3; i < 400; i++) {
    const r = (i * 7919) % 13
    if (r < 4) add(i, [60, 90, 120, 45, 150][r % 5], notes[i % notes.length])
    if (r === 1) add(i, 30, '下午續訪')
  }
}

// 預覽用：假的 OpenStreetMap 地址查詢（依地區給大概的座標）
const realFetch = window.fetch.bind(window)
window.fetch = (async (input: any, init?: any) => {
  const url = String(input)
  if (!url.includes('nominatim.openstreetmap.org')) return realFetch(input, init)
  if (url.includes('/reverse')) return new Response(JSON.stringify({ address: { city: '桃園市', suburb: '桃園區', road: '中正路' } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  const q = decodeURIComponent(url.split('q=')[1] ?? '')
  const base: Record<string, [number, number]> = { 中壢: [24.9575, 121.2250], 桃園: [24.9930, 121.3010], 八德: [24.9285, 121.2840], 板橋: [25.0110, 121.4630] }
  const hit = Object.entries(base).find(([k]) => q.includes(k))
  await new Promise(r => setTimeout(r, 150))
  const body = hit ? [{ lat: String(hit[1][0] + (q.length % 7) * 0.002), lon: String(hit[1][1] + (q.length % 5) * 0.002) }] : []
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}) as typeof fetch

// 預覽用：假的目前位置（桃園火車站附近）
try {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition: (ok: any) => setTimeout(() => ok({ coords: { latitude: 24.9894, longitude: 121.3137 } }), 400),
  } })
} catch { /* 忽略 */ }

if (mode !== 'empty') {
  const C = (id: string, name: string, address: string, area: string, next: string | null, status: string, lat: number | null, lng: number | null, notes: string | null, phone: string | null = null) =>
    db.contacts.push({ updated_at: '2026-12-01T00:00:00Z', id, name, address, area, phone, notes, status, interest: ({ c1: 4, c2: 5, c3: 2, c4: 1 } as Record<string, number>)[id] ?? 0, first_contact_date: ago(120), next_visit_date: next, lat, lng, geo_source: lat != null ? 'gps' : null, created_at: new Date().toISOString() })
  C('c1', '王太太', '桃園市桃園區中正路 100 號 3 樓', '桃園區', ahead(0), 'active', 24.9921, 121.3110, '喜歡談家庭，週六下午在家')
  C('c2', '陳先生', '桃園市中壢區環北路 50 號', '中壢區', ahead(3), 'active', null, null, '對預言有興趣', '0912-345-678')
  C('c3', '林小姐（早餐店）', '桃園市八德區介壽路 200 號', '八德區', ago(2), 'active', null, null, '早上 9 點後比較有空')
  C('c4', '張伯伯', '桃園市桃園區復興路 88 號', '桃園區', ahead(9), 'active', 24.9905, 121.3155, null)
  C('c5', '黃同學', '桃園市中壢區中大路 300 號', '中壢區', null, 'active', null, null, '大學生，用 LINE 聯絡')
  C('c6', '李媽媽', '桃園市桃園區民生路 15 號', '桃園區', null, 'paused', 24.9935, 121.3089, '最近比較忙，過年後再去')
  const V = (cid: string, d: number, discussion: string, scripture: string, reaction: string, plan: string) =>
    db.contact_visits.push({ id: crypto.randomUUID(), contact_id: cid, visit_date: ago(d), discussion, scripture, reaction, follow_up_plan: plan, not_home: false, qualities: ({ c1: '愛家人、熱情招待', c2: '喜歡追根究柢' } as Record<string, string>)[cid] ?? null, created_at: new Date(Date.now() - d * 864e5).toISOString() })
  V('c1', 6, '談到怎樣讓家庭更幸福', '以弗所書 5:33', '很認同，說先生最近工作壓力大', '帶〈家庭幸福〉手冊')
  V('c1', 20, '第一次見面，介紹網站', '詩篇 37:29', '願意下次再聊', '分享家庭的影片')
  V('c2', 10, '談到但以理書的預言', '但以理書 2:44', '問了很多問題', '準備一張預言時間表')
  C('c7', '吳小姐', '桃園市桃園區中山路 50 號', '桃園區', null, 'active', 24.9890, 121.3120, null)
  C('c8', '劉太太', '桃園市中壢區新生路 20 號', '中壢區', null, 'active', null, null, null)
  C('c9', '周先生', '桃園市桃園區三民路 66 號', '桃園區', null, 'active', null, null, null)
  C('c10', '許小姐', '桃園市八德區和平路 12 號', '八德區', null, 'active', null, null, null)
  C('c11', '蔡先生', '桃園市中壢區健行路 9 號', '中壢區', null, 'completed', null, null, null)
  db.bible_students.push({ id: 's3', contact_id: 'c9', start_date: ago(200), study_material: '聖經課程教材', current_progress: '第 9 課', frequency: '每週一次', notes: null, status: 'paused', next_session_date: null, skip_dates: [], extra_dates: [], created_at: '' })
  db.bible_students.push({ updated_at: '2026-12-01T00:00:00Z', id: 's4', contact_id: 'c10', start_date: ago(300), study_material: '聖經課程教材', current_progress: '第 3 課', frequency: '不固定', notes: null, status: 'ended', next_session_date: null, skip_dates: [], extra_dates: [], created_at: '' })
  db.bible_students.push({ id: 's1', contact_id: 'c7', start_date: ago(90), study_material: '聖經課程教材', current_progress: '第 6 課', frequency: '每週一次', notes: '喜歡先讀經文再討論', status: 'active', next_session_date: ahead(2), skip_dates: [], extra_dates: [], created_at: '' })
  db.bible_students.push({ id: 's2', contact_id: 'c8', start_date: ago(40), study_material: '聖經課程教材', current_progress: '第 2 課', frequency: '每兩週一次', notes: null, status: 'active', next_session_date: ahead(0), skip_dates: [], extra_dates: [], created_at: '' })
  const S = (sid: string, d: number, progress: string, content: string, notes: string | null) =>
    db.study_sessions.push({ id: crypto.randomUUID(), student_id: sid, session_date: ago(d), material: '聖經課程教材', content, progress, notes, created_at: new Date(Date.now() - d * 864e5).toISOString() })
  S('s1', 5, '第 6 課', '上帝的王國會帶來什麼', '問了很多關於樂園的問題'); S('s1', 12, '第 5 課', '聖經的作者是誰', null); S('s1', 33, '第 4 課', '禱告', null)
  S('s2', 14, '第 2 課', '怎樣認識上帝', '第一次邀先生一起聽'); S('s2', 28, '第 1 課', '聖經能幫助我們', null)
  V('c3', 16, '在店門口聊了五分鐘', '啟示錄 21:4', '說最近親人過世', '帶關於復活的單張')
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
  in(c: string, v: any[]) { this.filters.push(r => v.includes(r[c])); return this }
  lt(c: string, v: any) { this.filters.push(r => r[c] < v); return this }
  gte(c: string, v: any) { this.filters.push(r => r[c] >= v); return this }
  lte(c: string, v: any) { this.filters.push(r => r[c] <= v); return this }
  order(c: string, o?: { ascending?: boolean }) { this.orders.push([c, o?.ascending !== false]); return this }
  limit(n: number) { this.lim = n; return this }
  private off = 0
  range(a: number, b: number) { this.off = a; this.lim = b - a + 1; return this }
  single() { return this }
  private run() {
    // #nosql：模擬還沒執行最新 SQL 的狀態
    if (mode === 'nosql' && ['entry_places', 'goal_changes'].includes(this.table)) return { data: null, error: { code: 'PGRST205', message: 'missing' } }
    const rows = db[this.table]
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload]
      for (const p of list) {
        if (p.id && rows.some(r => r.id === p.id)) return { data: null, error: { code: '23505', message: 'duplicate' } }
        if (this.table === 'entry_places' && rows.some(r => r.entry_id === p.entry_id)) return { data: null, error: { code: '23505', message: 'duplicate' } }
        if (this.table === 'ministry_entries' && !(p.duration_minutes > 0)) return { data: null, error: { code: '23514', message: 'check' } }
      }
      list.forEach(p => rows.push({ ...p, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })); return { data: null, error: null }
    }
    if (this.op === 'upsert') {
      const ex = rows.find(r => this.keys.every(k => r[k] === this.payload[k]))
      if (ex) Object.assign(ex, this.payload); else rows.push({ ...this.payload })
      return { data: null, error: null }
    }
    const hit = rows.filter(r => this.filters.every(f => f(r)))
    if (this.op === 'update') { hit.forEach(r => Object.assign(r, this.payload, { updated_at: new Date().toISOString() })); return { data: null, error: null } }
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
