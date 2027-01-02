import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch(); const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
const open = async h => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} }); await p.goto('file:///home/claude/mj/preview/out/index.html#' + h); await p.waitForTimeout(900); return p }
const down = async p => { await p.getByRole('button', { name: '設定' }).click(); await p.waitForTimeout(400); const w = p.waitForEvent('download'); await p.getByRole('button', { name: '下載完整備份' }).click(); const f = await (await w).path(); return JSON.parse(fs.readFileSync(f, 'utf8')) }
// 還沒跑 SQL
let p = await open('nosql'), d = p.locator('[role=dialog]')
ok('沒跑 SQL：首頁正常', await p.locator('[data-tour="calendar"]').count() === 1 && await p.getByText('發生錯誤').count() === 0)
await p.getByRole('button', { name: '排今天的路線' }).click(); await p.waitForTimeout(700); ok('沒跑 SQL：路線照舊', await d.getByRole('link', { name: /用 Google 地圖導航/ }).count() === 1); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
await p.getByRole('button', { name: /再記錄/ }).click(); await p.waitForTimeout(500); ok('沒跑 SQL：表單提示', await d.getByText('要先在 Supabase 執行最新的 SQL').count() === 1)
await d.getByRole('button', { name: '增加小時' }).click(); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600); ok('沒跑 SQL：時間照常存', await d.count() === 0)
let bk = await down(p); ok('沒跑 SQL：備份照常', Array.isArray(bk.entry_places) && bk.entry_places.length === 0 && bk.ministry_entries.length > 10); await p.close()
// 備份與還原
p = await open('home'); bk = await down(p); ok('備份含傳道地點', bk.entry_places.length === 2, bk.entry_places[0].place); await p.close()
fs.writeFileSync('/tmp/bk.json', JSON.stringify(bk))
p = await open('home'); await p.getByRole('button', { name: '設定' }).click(); await p.waitForTimeout(400)
await p.locator('input[type=file]').setInputFiles('/tmp/bk.json'); await p.waitForTimeout(900)
const t = await p.locator('[role=alertdialog]').innerText(); ok('還原說明含地點', t.includes('2 個傳道地點'), t.slice(0, 80))
await p.locator('[role=alertdialog]').getByRole('button', { name: '還原' }).click(); await p.waitForTimeout(1500)
ok('還原成功', await p.getByText(/^已還原/).count() === 1)
bk = await down(p).catch(async () => { const w = p.waitForEvent('download'); await p.getByRole('button', { name: '下載完整備份' }).click(); return JSON.parse(fs.readFileSync(await (await w).path(), 'utf8')) }); ok('還原後有 4 個地點', bk.entry_places.length === 4); await p.close()
// 今天、一天兩個地點
p = await open('home'); d = p.locator('[role=dialog]')
for (const x of ['桃園市桃園區中正路 9 號', '桃園市八德區介壽路 3 號']) { await p.getByRole('button', { name: /再記錄/ }).click(); await p.waitForTimeout(500); await d.getByRole('button', { name: '增加小時' }).click(); await d.getByLabel('傳道地點', { exact: true }).fill(x); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(900) }
const pick = p.getByLabel('選擇傳道地點'); ok('一天兩個地點可以切換', await pick.getByRole('button').count() === 2)
await pick.getByRole('button').nth(1).click(); await p.waitForTimeout(200); await p.getByRole('button', { name: '排今天的路線' }).click(); await p.waitForTimeout(900)
ok('路線用選到的地點', (await d.getByLabel('傳道地點').innerText()).includes('八德區介壽路 3 號'))
const u = new URL(await d.getByRole('link', { name: /^傳道後導航/ }).getAttribute('href')); ok('今天的傳道後：從目前位置導航', u.searchParams.get('origin') === null)
await p.screenshot({ path: '/tmp/si-today.png' }); await p.close()
console.log({ pass, fail }, 'errors', errs); await b.close()
