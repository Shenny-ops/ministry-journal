// 首頁月曆「排續訪」：用地區篩選
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra = '') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900)
  const d = p.locator('[role=dialog]'), box = d.getByRole('group', { name: '篩選地區' })
  const names = () => d.locator('li b').allTextContents()
  const nav = async t => { await p.locator('nav').getByRole('button', { name: t }).click(); await p.waitForTimeout(500) }
  const openSheet = async () => { await nav('首頁'); await p.getByRole('button', { name: '排續訪／聖經課程' }).click(); await p.waitForTimeout(400) }
  // 先加一位沒填地址的，和一位在別區的
  for (const [n, a] of [['沒地址的人', ''], ['新竹的人', '新竹市東區測試路 1 號']]) {
    await nav('續訪'); await p.locator('[data-tour="add-visit"]').click(); await p.waitForTimeout(400)
    await d.getByLabel('姓名或稱呼').fill(n); if (a) await d.getByLabel('地址', { exact: true }).fill(a)
    await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600)
    await p.getByRole('button', { name: '續訪' }).first().click(); await p.waitForTimeout(300)
  }
  await openSheet()
  if (!(await box.count())) { ok(`${name} 聖經課程那欄沒有地區框`, true); await d.getByRole('button', { name: '續訪', exact: true }).click(); await p.waitForTimeout(200) }
  const all = await names()
  ok(`${name} 有地區框，預設全部`, await box.getByRole('button', { name: /^全部/ }).getAttribute('aria-pressed') === 'true', (await box.innerText()).replace(/\n/g, ' '))
  ok(`${name} 沒填地區排最後`, (await box.getByRole('button').last().innerText()).startsWith('沒填地區'))
  await p.screenshot({ path: `/tmp/area-${name}-all.png` })
  const y = (await box.boundingBox()).y
  await box.getByRole('button', { name: /^中壢區/ }).click(); await p.waitForTimeout(200)
  const zl = await names()
  ok(`${name} 只剩中壢區`, zl.length === 2 && zl.includes('陳先生') && zl.includes('黃同學'), zl.join('、'))
  ok(`${name} 框的位置沒有跳動`, Math.abs((await box.boundingBox()).y - y) < 1)
  await p.screenshot({ path: `/tmp/area-${name}-one.png` })
  await d.getByRole('button', { name: /黃同學/ }).click(); await p.waitForTimeout(600)
  ok(`${name} 排好後仍停在中壢區`, (await names()).length === 2 && await d.getByText('這天已排').count() >= 1)
  await box.getByRole('button', { name: /^沒填地區/ }).click(); await p.waitForTimeout(200)
  ok(`${name} 沒填地區找得到`, (await names()).join() === '沒地址的人')
  await box.getByRole('button', { name: /^沒填地區/ }).click(); await p.waitForTimeout(200)
  ok(`${name} 再按一次回到全部`, (await names()).length === all.length)
  await box.getByRole('button', { name: /^東區/ }).click(); await d.getByRole('button', { name: '完成' }).click(); await p.waitForTimeout(300)
  await openSheet(); if (!(await box.count())) await d.getByRole('button', { name: '續訪', exact: true }).click()
  ok(`${name} 重新打開回到全部`, (await names()).length === all.length)
  await p.goto('about:blank'); await p.goto('file:///home/claude/mj/preview/out/index.html#empty'); await p.waitForTimeout(900)
  await p.getByRole('button', { name: '排續訪／聖經課程' }).click(); await p.waitForTimeout(300)
  await d.getByRole('button', { name: '續訪', exact: true }).click(); await p.waitForTimeout(200)
  ok(`${name} 沒有續訪時不顯示框`, await box.count() === 0 && await d.getByText('還沒有持續中的續訪').count() === 1)
  await ctx.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
