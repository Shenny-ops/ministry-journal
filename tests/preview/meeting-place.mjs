import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
const day = n => { const d = new Date(Date.now() + n * 864e5); return d }
for (const [name, w, h] of [['phone', 390, 844], ['small', 360, 640], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  const start = async () => { await p.goto('about:blank'); await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900) }
  const d = p.locator('[role=dialog]')
  const pick = async n => { const t = day(n), l = `${t.getMonth() + 1} 月 ${t.getDate()} 日`; const c = p.locator('[data-tour="calendar"] button'); const all = await c.all(); for (const x of all) { const a = (await x.getAttribute('aria-label')) ?? ''; if (a.includes(l) || a.includes(`${t.getMonth() + 1}/${t.getDate()}`)) { await x.click(); await p.waitForTimeout(400); return true } } return false }
  await start(); ok(`${name} 選明天`, await pick(1))
  const near = p.locator('[data-tour="nearby"]')
  ok(`${name} 顯示地點與附近推薦`, await p.getByText('桃園區復興路 1 號（車站前）').count() >= 1 && await near.count() === 1, (await near.innerText().catch(() => '')).replace(/\n+/g, ' / '))
  await near.scrollIntoViewIfNeeded(); await p.screenshot({ path: `/tmp/sh-${name}-1.png` })
  await near.getByRole('button', { name: '張伯伯 排在傳道前' }).click(); await p.waitForTimeout(600)
  ok(`${name} 不推薦今天就要去的人`, !(await near.innerText()).includes('王太太'))
  await near.getByRole('button', { name: '看全部' }).click(); await p.waitForTimeout(400)
  await d.getByRole('button', { name: /王太太/ }).click(); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  const card = await p.locator('section').filter({ hasText: '預計續訪' }).first().innerText()
  ok(`${name} 名單標出前後`, /張伯伯[\s\S]*傳道前/.test(card) && /王太太[\s\S]*傳道後/.test(card))
  await p.screenshot({ path: `/tmp/sh-${name}-2.png` })
  await p.getByRole('button', { name: '排這天的路線' }).click(); await p.waitForTimeout(900)
  const L = async n => (await d.getByRole('list', { name: n, exact: true }).locator('li b').allTextContents())
  const url = async re => { const l = d.getByRole('link', { name: re }); if (!await l.count()) return null; const u = new URL(await l.first().getAttribute('href')); return { o: u.searchParams.get('origin'), d: u.searchParams.get('destination'), w: u.searchParams.get('waypoints') } }
  ok(`${name} 分成前後`, (await L('傳道前')).join() === '張伯伯' && (await L('傳道後')).join() === '王太太')
  let a = await url(/^傳道前導航/), c = await url(/^傳道後導航/)
  ok(`${name} 傳道前：現在位置→張伯伯→地點`, !a.o && a.w === '24.9905,121.3155' && a.d === '桃園市桃園區復興路 1 號', JSON.stringify(a))
  ok(`${name} 傳道後：從地點出發`, c.o === '桃園市桃園區復興路 1 號' && c.d === '24.9921,121.311', JSON.stringify(c))
  await p.screenshot({ path: `/tmp/sh-${name}-3.png` })
  await d.getByRole('button', { name: '黃同學 加到傳道後' }).click().catch(async () => { await d.getByRole('button', { name: /看全部/ }).click(); await d.getByRole('button', { name: '黃同學 加到傳道後' }).click() }); await p.waitForTimeout(600)
  ok(`${name} 加入第三位`, (await L('傳道後')).includes('黃同學'))
  await d.getByRole('button', { name: '改到傳道前' }).first().click(); await p.waitForTimeout(300)
  ok(`${name} 改到傳道前`, (await L('傳道前')).length === 2 && (await L('傳道後')).length === 1, (await L('傳道前')).join())
  await d.getByRole('list', { name: '傳道前' }).getByRole('button', { name: /往後$/ }).first().click(); await p.waitForTimeout(300)
  const order = (await L('傳道前')).join(), aft = (await L('傳道後')).join()
  await p.screenshot({ path: `/tmp/sh-${name}-4.png` })
  ok(`${name} 路線不溢出`, await d.evaluate(e => e.scrollWidth <= e.clientWidth))
  await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '排這天的路線' }).click(); await p.waitForTimeout(800)
  ok(`${name} 重開後順序還在`, (await L('傳道前')).join() === order && (await L('傳道後')).join() === aft, order)
  await d.getByRole('button', { name: '重新自動排順序' }).click(); await p.waitForTimeout(200); ok(`${name} 可以改回自動`, await d.getByRole('button', { name: '重新自動排順序' }).count() === 0)
  await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  await near.getByRole('button', { name: '看全部' }).click(); await p.waitForTimeout(400)
  ok(`${name} 看全部：依遠近排`, (await d.innerText()).includes('離傳道地點約'), (await d.locator('li b').allTextContents()).join())
  await p.screenshot({ path: `/tmp/sh-${name}-5.png` })

  // 規劃時填地點
  await start(); ok(`${name} 選後天`, await pick(2)); await p.getByRole('button', { name: '新增規劃' }).click(); await p.waitForTimeout(500)
  const inp = d.getByLabel('傳道地點', { exact: true })
  ok(`${name} 表單有選填地點與最近地點`, await inp.count() === 1 && await d.getByLabel('最近去過的地點').getByRole('button').count() === 2)
  await d.getByRole('radio', { name: /其他服務/ }).click(); await p.waitForTimeout(150); const hidden = await inp.count() === 0
  await d.getByRole('radio', { name: '傳道' }).click(); await p.waitForTimeout(150); ok(`${name} 只有傳道才有地點`, hidden && await inp.count() === 1)
  await d.getByRole('button', { name: '增加小時' }).click()
  await inp.fill('桃園市中壢區新的地點路 8 號'); await p.waitForTimeout(150); await p.screenshot({ path: `/tmp/sh-${name}-6.png`, fullPage: false })
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(1500)
  ok(`${name} 存檔後有推薦（同地區）`, await near.count() === 1 && (await near.innerText()).includes('陳先生'))
  await near.getByRole('button', { name: '看全部' }).click(); await p.waitForTimeout(400)
  ok(`${name} 地點自動查到位置`, (await d.innerText()).includes('離傳道地點約')); await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  // 編輯：帶入地點、清空就移除
  await p.getByText('中壢區新的地點路 8 號').first().click(); await p.waitForTimeout(600)
  ok(`${name} 編輯帶入地點`, await inp.inputValue() === '桃園市中壢區新的地點路 8 號')
  await inp.fill(''); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  ok(`${name} 清空就移除`, await near.count() === 0 && await p.getByText('新的地點路').count() === 0)
  ok(`${name} 首頁沒有橫向捲動`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await ctx.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
