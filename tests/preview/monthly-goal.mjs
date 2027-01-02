import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch(); const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['small', 360, 640], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, acceptDownloads: true })
  const open = async m => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} }); await p.goto('file:///home/claude/mj/preview/out/index.html#' + m); await p.waitForTimeout(800); await p.locator('nav').getByRole('button', { name: '統計' }).click(); await p.waitForTimeout(500); return p }
  let p = await open('home'); const d = p.locator('[role=dialog]'), g = p.locator('[data-tour="goal"]')
  // 先設整年 600
  await g.getByRole('button', { name: '設定目標' }).click(); await p.waitForTimeout(350)
  await d.getByRole('radio', { name: '整年一個數字' }).click(); await d.locator('input').fill('600'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600)
  ok(`${name} 整年目標照舊`, /\/ 600 小時/.test(await g.innerText()) && /平均每月約/.test(await g.innerText()) && await p.getByTestId('this-month').count() === 0)
  // 三月起 100
  await g.getByRole('button', { name: '調整' }).click(); await p.waitForTimeout(350)
  ok(`${name} 列出目前目標`, /9–8 月[\s\S]*每月 50 小時[\s\S]*整年 600/.test(await d.innerText()))
  await d.locator('select').selectOption('2027-03'); await d.locator('input').fill('100'); await p.waitForTimeout(150)
  const pv = await d.getByLabel('改了之後').innerText(); ok(`${name} 存之前先說明`, pv.includes('從 600 變成 900 小時') && pv.includes('9–2 月每月 50') && pv.includes('3–8 月每月 100') && pv.includes('以前不會變'), pv.replace(/\n/g, ' '))
  await p.screenshot({ path: `/tmp/sj-${name}-1.png` })
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  const t = await g.innerText(); ok(`${name} 年度變 900、有這個月`, /\/ 900 小時/.test(t) && /這個月/.test(t) && /\/ 50 小時/.test(t), t.replace(/\n+/g, ' / '))
  await p.screenshot({ path: `/tmp/sj-${name}-2.png`, fullPage: true })
  // 再改一次：六月起 70
  await g.getByRole('button', { name: '調整' }).click(); await p.waitForTimeout(350)
  await p.screenshot({ path: `/tmp/sj-${name}-3.png` })
  await d.locator('select').selectOption('2027-06'); await d.locator('input').fill('70'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  ok(`${name} 再改一次`, /\/ 810 小時/.test(await g.innerText()) && (await g.innerText()).includes('9–2 月每月 50・3–5 月每月 100・6–8 月每月 70'))
  await g.getByRole('button', { name: '調整' }).click(); await p.waitForTimeout(350)
  await d.getByRole('button', { name: '修改 2027 年 3 月的目標' }).click(); ok(`${name} 修改會帶入`, await d.locator('input').inputValue() === '100' && await d.locator('select').inputValue() === '2027-03')
  await d.getByRole('button', { name: '刪除 2027 年 6 月的目標' }).click(); await p.waitForTimeout(200); await p.locator('[role=alertdialog]').getByRole('button', { name: '刪除' }).click(); await p.waitForTimeout(600)
  ok(`${name} 刪除回到前一次`, (await d.innerText()).includes('年度共 900 小時')); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  // 折抵
  await g.getByRole('checkbox').click(); await p.waitForTimeout(500); ok(`${name} 折抵可勾選`, await g.getByRole('checkbox').isChecked() && (await g.innerText()).includes('＋折抵'))
  ok(`${name} 沒有橫向捲動`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  // 備份含每月目標
  if (name === 'phone') {
    await p.locator('nav').getByRole('button', { name: '首頁' }).click(); await p.waitForTimeout(400); await p.getByRole('button', { name: '設定' }).click(); await p.waitForTimeout(400)
    const w1 = p.waitForEvent('download'); await p.getByRole('button', { name: '下載完整備份' }).click(); const f = await (await w1).path(); const j = JSON.parse(fs.readFileSync(f, 'utf8')); ok('備份含每月目標', j.goal_changes.length === 1 && j.goal_changes[0].month_hours === 100 && j.goal_changes[0].include_credit === true)
    fs.copyFileSync(f, '/tmp/bk2.json'); const q = await open('home'); await q.locator('nav').getByRole('button', { name: '首頁' }).click(); await q.waitForTimeout(300); await q.getByRole('button', { name: '設定' }).click(); await q.waitForTimeout(400)
    await q.locator('input[type=file]').setInputFiles('/tmp/bk2.json'); await q.waitForTimeout(900); const a = q.locator('[role=alertdialog]'); ok('還原說明', (await a.innerText()).includes('1 個每月目標')); await a.getByRole('button', { name: '還原' }).click(); await q.waitForTimeout(1200); ok('還原成功', await q.getByText(/^已還原/).count() === 1); await q.close()
  }
  await p.close()
  // 只設每月、沒有整年
  p = await open('home'); { const d = p.locator('[role=dialog]'), g = p.locator('[data-tour="goal"]')
    await g.getByRole('button', { name: '設定目標' }).click(); await p.waitForTimeout(350); await d.locator('select').selectOption('2027-03'); await d.locator('input').fill('100'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600)
    const t = await g.innerText(); ok(`${name} 只從三月開始：不算前面月份`, /^年度目標[\s\S]*\n0\n? ?\/ 600 小時/.test(t) && !t.includes('這個月'), t.replace(/\n+/g, ' / ')) }
  await p.close()
  p = await open('nosql'); { const d = p.locator('[role=dialog]'), g = p.locator('[data-tour="goal"]')
    await g.getByRole('button', { name: '設定目標' }).click(); await p.waitForTimeout(350); await d.locator('input').fill('600'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(500); ok(`${name} 沒跑 SQL：整年目標照常`, /\/ 600 小時/.test(await g.innerText()))
    await g.getByRole('button', { name: '調整' }).click(); await p.waitForTimeout(350); await d.getByRole('radio', { name: '每月目標' }).click(); ok(`${name} 沒跑 SQL：有提示`, (await d.innerText()).includes('（013）')) }
  await ctx.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
