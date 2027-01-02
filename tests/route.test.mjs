import esbuild from '/opt/npm-tools/node_modules/esbuild/lib/main.js'
esbuild.buildSync({ entryPoints: ['/home/claude/mj/src/lib/route.ts','/home/claude/mj/src/lib/geo.ts'], bundle: true, format: 'esm', outdir: '/tmp/rt', outExtension: { '.js': '.mjs' } })
const { orderStops, routeUrl, destOf } = await import('/tmp/rt/route.mjs'); const { distance } = await import('/tmp/rt/geo.mjs')
const len = (l, f) => { let d = 0, a = f; for (const s of l) { if (a) d += distance(a, s); a = s } return d }
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]))
let bad = 0
for (let t = 0; t < 60; t++) { const n = 1 + t % 7, f = t % 3 ? { lat: 24.99, lng: 121.31 } : null
  const st = Array.from({ length: n }, (_, i) => ({ id: 's' + i, name: 's' + i, address: null, area: null, lat: 24.9 + Math.random() * .2, lng: 121.2 + Math.random() * .2, geo_source: 'gps', kind: 'visit' }))
  const best = Math.min(...perms(st).map(p => len(p, f))), got = orderStops(st, f)
  if (got.length !== n || Math.abs(len(got, f) - best) > 1e-6) bad++ }
console.log('最短路線比對', bad === 0 ? 'PASS' : 'FAIL ' + bad)
const S = (id, o) => ({ id, name: id, address: null, area: null, lat: null, lng: null, geo_source: null, kind: 'visit', ...o })
const o = orderStops([S('x', { area: '中壢區', address: 'A' }), S('a', { area: '桃園區', lat: 24.99, lng: 121.31 }), S('y', { area: '桃園區', address: 'B' }), S('b', { area: '中壢區', lat: 24.95, lng: 121.22 })], { lat: 24.99, lng: 121.31 }).map(s => s.id).join('')
console.log('沒位置的排同區後面', o === 'aybx' ? 'PASS' : 'FAIL ' + o)
console.log('地點來源', destOf(S('g', { address: '甲', lat: 1, lng: 2, geo_source: 'gps' })) === '1,2' && destOf(S('g', { address: '甲', lat: 1, lng: 2, geo_source: 'address' })) === '甲' && destOf(S('g', { lat: 1, lng: 2, geo_source: 'address' })) === '1,2' ? 'PASS' : 'FAIL')
const t0 = Date.now(); orderStops(Array.from({ length: 10 }, (_, i) => S('' + i, { lat: 25 + Math.random(), lng: 121 + Math.random() })), null); console.log('10 站耗時', Date.now() - t0, 'ms')
const long = routeUrl(Array.from({ length: 10 }, (_, i) => S('' + i, { address: '桃園市中壢區環北路三段一百二十五巷 ' + i + ' 號 12 樓之 3' }))); console.log('10 站網址長度', long.length)
const D = a => destOf(S('z', { address: a }))
const cases = [['桃園市桃園區中正路 100 號 3 樓','桃園市桃園區中正路 100 號'],['中正路5號之2 12F','中正路5號之2'],['中正路5號二樓之3','中正路5號'],['桃園市八德區介壽路 200 號','桃園市八德區介壽路 200 號'],['3號公園旁','3號公園旁'],['環北路50號旁的早餐店','環北路50號旁的早餐店']]
console.log('去掉樓層', cases.every(([a, b]) => D(a) === b) ? 'PASS' : 'FAIL ' + cases.map(([a]) => D(a)))
let bad2 = 0
for (let t = 0; t < 40; t++) { const n = 1 + t % 7, f = { lat: 24.99, lng: 121.31 }, e = { lat: 24.95, lng: 121.25 }
  const st = Array.from({ length: n }, (_, i) => ({ id: 's' + i, name: 's' + i, address: null, area: null, lat: 24.9 + Math.random() * .2, lng: 121.2 + Math.random() * .2, geo_source: 'gps', kind: 'visit' }))
  const L = l => len(l, f) + distance(l[l.length - 1], e)
  if (Math.abs(L(orderStops(st, f, e)) - Math.min(...perms(st).map(L))) > 1e-6) bad2++ }
console.log('有起點和終點的最短路線', bad2 === 0 ? 'PASS' : 'FAIL ' + bad2)
