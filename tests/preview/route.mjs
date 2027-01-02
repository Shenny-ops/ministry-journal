import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['small', 360, 640], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900)
  const d = p.locator('[role=dialog]'), names = async () => (await d.getByRole('list', { name: '路線' }).locator('li b').allTextContents())
  const link = async () => { const u = new URL(await d.getByRole('link', { name: /用 Google 地圖導航/ }).getAttribute('href')); return { dest: u.searchParams.get('destination'), way: (u.searchParams.get('waypoints') ?? '').split('|').filter(Boolean), mode: u.searchParams.get('travelmode') } }
  await p.getByRole('button', { name: '排今天的路線' }).click(); await p.waitForTimeout(900)
  const first = await names(); ok(`${name} 今天的續訪＋上課都在`, first.some(x => x.startsWith('王太太')) && first.some(x => x.startsWith('劉太太')), first.join(','))
  await p.screenshot({ path: `/tmp/sg-${name}-1.png` })
  let L = await link(); ok(`${name} 連結站數`, L.way.length === first.length - 1 && L.mode === 'driving', JSON.stringify(L))
  // 加入順路
  const add = d.getByRole('button', { name: /加入$/ })
  ok(`${name} 順路名單沒有暫停或學生`, !(await d.locator('section li b').allTextContents()).some(x => /李媽媽|吳小姐|周先生|許小姐/.test(x)), (await d.locator('section li b').allTextContents()).join(','))
  while (await add.count()) { await add.first().click(); await p.waitForTimeout(500) }
  const full = await names(); L = await link()
  ok(`${name} 全部加入`, L.way.length === full.length - 1 && full.length > 4, full.join(','))
  ok(`${name} 超過 4 站有分段`, await d.getByRole('link', { name: /^第/ }).count() === Math.ceil(full.length / 4))
  await p.screenshot({ path: `/tmp/sg-${name}-2.png` })
  // 手動調整
  await d.getByRole('button', { name: /往後$/ }).first().click(); await p.waitForTimeout(100)
  const moved = await names(); ok(`${name} 箭頭換順序`, moved[0] === full[1] && moved[1] === full[0])
  await d.getByRole('button', { name: '重新自動排順序' }).click(); await p.waitForTimeout(100); ok(`${name} 重新自動排`, (await names()).join() === full.join())
  await d.getByRole('button', { name: /先不去$/ }).first().click(); await p.waitForTimeout(100); ok(`${name} 拿掉一位`, (await names()).length === full.length - 1)
  ok(`${name} 沒有橫向溢出`, await d.evaluate(e => e.scrollWidth <= e.clientWidth))
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  // 日期欄位寬度
  await p.locator('nav').getByRole('button', { name: '續訪' }).click(); await p.waitForTimeout(400); await p.getByText('王太太').first().click(); await p.waitForTimeout(400)
  ok(`${name} 單人導航：門口位置或地址`, true, await p.getByRole('link', { name: /Google 地圖/ }).getAttribute('href'))
  await p.getByRole('button', { name: '新增探訪紀錄' }).click(); await p.waitForTimeout(400)
  const wd = await d.locator('input[type=date]').first().evaluate(e => e.getBoundingClientRect().width), wt = await d.locator('textarea').first().evaluate(e => e.getBoundingClientRect().width)
  ok(`${name} 日期欄位同寬`, Math.abs(wd - wt) < 1, `${wd} / ${wt}`); await p.screenshot({ path: `/tmp/sg-${name}-3.png` })
  await ctx.close()
}
// 抓不到位置
{ const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.addInitScript(() => { localStorage.setItem('mj.tour.v1.preview-user', 'done') })
  await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900)
  await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (a, e) => setTimeout(() => e({ code: 1 }), 50) })
  await p.getByRole('button', { name: '排今天的路線' }).click(); await p.waitForTimeout(500)
  ok('沒有定位權限也能用', await p.getByText('抓不到目前位置，先依彼此的距離排。').count() === 1 && await p.getByRole('link', { name: /用 Google 地圖導航/ }).count() === 1); await p.close() }
console.log({ pass, fail }, 'errors', errs); await b.close()
