import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch(); const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['small', 360, 640], ['ipad', 1180, 820]]) {
  const start = async mode => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, timezoneId: 'Asia/Taipei' }); p.on('pageerror', e => errs.push(e.message))
    await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
    await p.clock.setFixedTime(new Date('2027-04-10T10:00:00+08:00'))
    await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(800)
    const nav = async t => { await p.locator('nav').getByRole('button', { name: t }).click(); await p.waitForTimeout(500) }
    const d = p.locator('[role=dialog]'), g = p.locator('[data-tour="goal"]')
    await nav('統計')
    if (mode !== 'none') { await g.getByRole('button', { name: /設定目標/ }).click(); await p.waitForTimeout(350); await d.getByRole('radio', { name: '整年一個數字' }).click(); await d.locator('input').fill('750'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600) }
    if (mode === 'month') { await g.getByRole('button', { name: '調整' }).click(); await p.waitForTimeout(350); await d.locator('select').selectOption('2027-03'); await d.locator('input').fill('100'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600) }
    const go = async t => { await p.clock.setFixedTime(new Date(t)); await nav('統計'); await nav('首頁'); await p.waitForTimeout(500) }
    return { p, d, g, nav, go, box: p.getByLabel('新年度目標') }
  }
  let x = await start('month')
  await x.go('2027-08-31T10:00:00+08:00'); ok(`${name} 8 月不問`, await x.box.count() === 0)
  await x.go('2027-09-01T10:00:00+08:00'); ok(`${name} 9 月會問`, await x.box.count() === 1 && (await x.box.innerText()).includes('沿用每月 100 小時，整年是 1200 小時'), (await x.box.innerText()).replace(/\n+/g, ' / '))
  await x.p.screenshot({ path: `/tmp/sl-${name}.png` })
  ok(`${name} 沒有橫向捲動`, await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await x.box.getByRole('button', { name: '一樣，沿用' }).click(); await x.p.waitForTimeout(700); ok(`${name} 沿用後不再問`, await x.box.count() === 0)
  await x.nav('統計'); ok(`${name} 新年度 1200`, /\/ 1200 小時/.test(await x.g.innerText())); await x.nav('首頁'); ok(`${name} 回首頁也不問`, await x.box.count() === 0)
  await x.p.close()
  x = await start('month'); await x.go('2027-09-05T10:00:00+08:00'); await x.box.getByRole('button', { name: '調整' }).click(); await x.p.waitForTimeout(400)
  ok(`${name} 調整從 9 月開始`, await x.d.locator('select').inputValue() === '2027-09'); await x.d.locator('input').fill('80'); await x.d.getByRole('button', { name: '儲存' }).click(); await x.p.waitForTimeout(800)
  ok(`${name} 調整後不再問`, await x.box.count() === 0 && await x.d.count() === 0); await x.nav('統計'); ok(`${name} 新年度 960`, /\/ 960 小時/.test(await x.g.innerText())); await x.p.close()
  x = await start('month'); await x.go('2027-09-05T10:00:00+08:00'); await x.box.getByRole('button', { name: '不設' }).click(); await x.p.waitForTimeout(700); await x.nav('統計'); ok(`${name} 不設：沒有目標`, (await x.g.innerText()).includes('設定目標')); await x.nav('首頁'); ok(`${name} 不設後不再問`, await x.box.count() === 0); await x.p.close()
  x = await start('year'); await x.go('2027-09-05T10:00:00+08:00'); ok(`${name} 整年目標也會問`, (await x.box.innerText()).includes('去年的目標是整年 750 小時')); await x.box.getByRole('button', { name: '一樣，沿用' }).click(); await x.p.waitForTimeout(700); await x.nav('統計'); ok(`${name} 整年沿用 750`, /\/ 750 小時/.test(await x.g.innerText())); await x.p.close()
  x = await start('none'); await x.go('2027-09-05T10:00:00+08:00'); ok(`${name} 沒設過目標不問`, await x.box.count() === 0); await x.p.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
