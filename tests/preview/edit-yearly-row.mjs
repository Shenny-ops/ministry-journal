import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch(); const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['ipad', 1180, 820]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(800); await p.locator('nav').getByRole('button', { name: '統計' }).click(); await p.waitForTimeout(500)
  const d = p.locator('[role=dialog]'), g = p.locator('[data-tour="goal"]')
  const open = async () => { await g.getByRole('button', { name: /調整|設定目標/ }).click(); await p.waitForTimeout(350) }
  const save = async () => { await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600) }
  // 重現截圖的狀態：整年 750、1 月起 50、3 月起 100
  await open(); await d.getByRole('radio', { name: '整年一個數字' }).click(); await d.locator('input').fill('750'); await save()
  for (const [m, v] of [['2027-01', '50'], ['2027-03', '100']]) { await open(); await d.locator('select').selectOption(m); await d.locator('input').fill(v); await save() }
  ok(`${name} 重現 950`, /\/ 950 小時/.test(await g.innerText()))
  await open(); await d.getByRole('button', { name: '修改 9–12 月的目標' }).click()
  ok(`${name} 鉛筆帶入 9 月`, await d.locator('select').inputValue() === '2026-09' && await d.locator('input').inputValue() === '62.5')
  await d.locator('input').fill('50'); await p.waitForTimeout(150)
  const t = (await d.getByLabel('改了之後').innerText()).replace(/\n/g, ' '); ok(`${name} 說明正確`, t.includes('從 950 變成 900 小時'), t)
  await p.screenshot({ path: `/tmp/sk-${name}.png` }); await save()
  ok(`${name} 改成 900，其他月份不變`, /\/ 900 小時/.test(await g.innerText()) && (await g.innerText()).includes('9–12 月每月 50・1–2 月每月 50・3–8 月每月 100'))
  await p.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
