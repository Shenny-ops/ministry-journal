import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['small', 360, 640], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  const start = async () => {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message))
    await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
    await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900); return p
  }
  let p = await start()
  const box = p.locator('[data-tour="overdue"]'), d = p.locator('[role=dialog]')
  ok(`${name} 提醒出現且收起`, (await box.innerText()).includes('有 1 位') && await box.locator('li').count() === 0, (await box.innerText()).replace(/\n/g, ' / '))
  await p.screenshot({ path: `/tmp/se-${name}-home.png` })
  await box.getByRole('button').first().click(); await p.waitForTimeout(250)
  await p.screenshot({ path: `/tmp/se-${name}-open.png` })
  await box.getByRole('button', { name: '改日期' }).click(); await p.waitForTimeout(400)
  await p.screenshot({ path: `/tmp/se-${name}-move.png` })
  await d.getByRole('button', { name: '3 天後' }).click(); await d.getByRole('button', { name: /^改到/ }).click(); await p.waitForTimeout(600)
  ok(`${name} 改日期後提醒消失`, await box.count() === 0)
  await p.locator('nav').getByRole('button', { name: '續訪' }).click(); await p.waitForTimeout(500)
  ok(`${name} 名單顯示 3 天後`, /林小姐[\s\S]*3 天後/.test(await p.locator('ul').first().innerText()))
  await p.close()

  p = await start(); { const box = p.locator('[data-tour="overdue"]'), d = p.locator('[role=dialog]')
    await box.getByRole('button').first().click(); await box.getByRole('button', { name: '去了，寫紀錄' }).click(); await p.waitForTimeout(400)
    ok(`${name} 紀錄表單有名字`, await d.getByText('林小姐（早餐店）・探訪紀錄').count() === 1)
    await p.screenshot({ path: `/tmp/se-${name}-went.png` })
    // 探訪日期比預計日期早，也要清掉
    const early = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10)
    await d.locator('input[type=date]').first().fill(early)
    await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
    ok(`${name} 補紀錄後提醒消失`, await box.count() === 0); await p.close() }

  p = await start(); { const box = p.locator('[data-tour="overdue"]'), d = p.locator('[role=dialog]')
    await box.getByRole('button').first().click(); await box.getByRole('button', { name: '不在家' }).click(); await p.waitForTimeout(400)
    await d.getByRole('button', { name: /儲存|記錄/ }).last().click(); await p.waitForTimeout(700)
    ok(`${name} 不在家後提醒消失`, await box.count() === 0); await p.close() }

  p = await start(); { const box = p.locator('[data-tour="overdue"]'), d = p.locator('[role=dialog]')
    await box.getByRole('button').first().click(); await box.getByRole('button', { name: '改日期' }).click(); await p.waitForTimeout(400)
    await d.getByRole('button', { name: /先不排/ }).click(); await p.waitForTimeout(600)
    ok(`${name} 先不排後提醒消失`, await box.count() === 0)
    const bk = p.locator('[data-testid="backup-due"]')
    ok(`${name} 備份提醒`, await bk.count() === 1, (await bk.innerText()).replace(/\n/g, ' / '))
    await bk.click(); await p.waitForTimeout(500)
    ok(`${name} 直接到備份按鈕`, await p.getByRole('button', { name: '下載完整備份' }).isVisible() && await p.getByRole('button', { name: '下載完整備份' }).evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight }))
    await p.screenshot({ path: `/tmp/se-${name}-backup.png` })
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null)
    await p.getByRole('button', { name: '下載完整備份' }).click(); await dl; await p.waitForTimeout(500)
    await p.getByRole('button', { name: '返回' }).click(); await p.waitForTimeout(700)
    ok(`${name} 備份後提醒消失`, await bk.count() === 0); await p.close() }
  // 橫向不溢出
  p = await start(); ok(`${name} 沒有橫向捲動`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.close(); await ctx.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
