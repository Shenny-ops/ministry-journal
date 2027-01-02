import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['ipad', 820, 1180]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  const d = p.locator('[role=dialog]'), ask = d.getByRole('group', { name: '同名確認' })
  const nav = async t => { await p.locator('nav').getByRole('button', { name: t }).click(); await p.waitForTimeout(500) }
  const start = async () => { await p.goto('about:blank'); await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(900); await nav('聖經學生'); await p.locator('[data-tour="add-student"]').click(); await p.waitForTimeout(500) }
  const nameBox = () => d.getByLabel('姓名或稱呼')
  await start()
  await nameBox().fill('林小'); await p.waitForTimeout(100); ok(`${name} 打一半不問`, await ask.count() === 0)
  await nameBox().fill('林小姐'); await p.waitForTimeout(150); ok(`${name} 同名會問`, await ask.count() === 1, (await ask.innerText()).replace(/\n/g, ' / '))
  await p.screenshot({ path: `/tmp/sf-${name}-ask.png` })
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(400)
  ok(`${name} 沒回答不會存`, await d.count() === 1 && await p.getByText('先選一下是不是同一位').count() === 1)
  await d.getByLabel('使用的教材').fill('聖經課程')
  await d.getByLabel('電話或聯絡方式（選填）').fill('0912-000-111')
  await ask.getByRole('button', { name: /直接轉成聖經學生/ }).click(); await p.waitForTimeout(300)
  await p.screenshot({ path: `/tmp/sf-${name}-picked.png` })
  ok(`${name} 切到轉換，教材保留`, await d.getByText('把 林小姐（早餐店） 轉成聖經學生').count() === 1 && await d.getByLabel('使用的教材').inputValue() === '聖經課程' && await nameBox().count() === 0)
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  ok(`${name} 轉換完成並打開學生頁`, await p.getByRole('heading', { name: '林小姐（早餐店）' }).count() === 1)
  await p.getByRole('button', { name: /基本資料/ }).click(); await p.waitForTimeout(500)
  ok(`${name} 補上電話、紀錄保留`, await p.getByText('0912-000-111').count() === 1 && !(await p.getByText('還沒有探訪紀錄').count()))
  await nav('續訪'); await p.getByRole('button', { name: '全部', exact: true }).click(); await p.waitForTimeout(300)
  ok(`${name} 續訪沒有他，也沒有重複`, await p.locator('ul li b').filter({ hasText: '林小姐' }).count() === 0)
  await nav('聖經學生'); ok(`${name} 學生只有一位林小姐`, await p.locator('ul li b').filter({ hasText: '林小姐' }).count() === 1)
  // 另一個人
  await start(); await nameBox().fill('林小姐'); await ask.getByRole('button', { name: '不是，這是另一個人' }).click(); await p.waitForTimeout(200)
  ok(`${name} 回答不是後不再問`, await ask.count() === 0)
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  ok(`${name} 可以另外新增`, await p.getByRole('heading', { name: '林小姐', exact: true }).count() === 1)
  await nav('續訪'); ok(`${name} 原本的林小姐還在續訪`, await p.locator('ul li b').filter({ hasText: '林小姐（早餐店）' }).count() === 1)
  // 已經是學生
  await start(); await nameBox().fill('吳小姐'); await p.waitForTimeout(200)
  ok(`${name} 已是學生的提示`, (await ask.innerText()).includes('聖經學生・進行中'))
  await ask.getByRole('button', { name: /打開他的資料/ }).click(); await p.waitForTimeout(600)
  ok(`${name} 打開既有學生`, await d.count() === 0 && await p.getByRole('heading', { name: '吳小姐' }).count() === 1)
  // 選錯了
  await start(); await nameBox().fill('張伯伯'); await ask.getByRole('button', { name: /直接轉/ }).click(); await p.waitForTimeout(200)
  await d.getByRole('button', { name: '選錯了，改成新增' }).click(); await p.waitForTimeout(200)
  ok(`${name} 選錯可以回來`, await nameBox().inputValue() === '張伯伯' && await ask.count() === 0)
  // 沒有同名
  await start(); await nameBox().fill('全新的人'); ok(`${name} 沒同名不問`, await ask.count() === 0)
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600); ok(`${name} 正常新增`, await p.getByRole('heading', { name: '全新的人' }).count() === 1)
  await ctx.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
