import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const errs = []; let pass = 0, fail = 0
const ok = (n, c, extra='') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, extra) }
for (const [name, w, h] of [['phone', 390, 844], ['ipad', 820, 1180]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  p.on('pageerror', e => errs.push(e.message))
  await p.addInitScript(() => { try { localStorage.setItem('mj.tour.v1.preview-user', 'done') } catch {} })
  await p.goto('file:///home/claude/mj/preview/out/index.html#home'); await p.waitForTimeout(1000)
  const nav = async t => { await p.locator('nav').getByRole('button', { name: t }).click(); await p.waitForTimeout(500) }
  const names = async () => (await p.locator('ul li b').allTextContents())
  const filt = async t => { await p.getByRole('button', { name: t, exact: true }).first().click(); await p.waitForTimeout(250); return names() }
  const S = ['吳小姐', '劉太太', '周先生', '許小姐']
  await nav('續訪')
  for (const f of ['全部', '暫停', '已結束', '持續中']) { const n = await filt(f); ok(`${name} 續訪/${f} 沒有學生`, !n.some(x => S.includes(x)), n.join(',')) }
  await p.screenshot({ path: `/tmp/sd-${name}-list.png` })
  // 結束課程一次搞定
  await nav('學生'); await p.getByText('吳小姐').first().click(); await p.waitForTimeout(500)
  await p.screenshot({ path: `/tmp/sd-${name}-student.png`, fullPage: true })
  await p.getByRole('button', { name: '編輯' }).click(); await p.waitForTimeout(400)
  const d = p.locator('[role=dialog]')
  await d.getByRole('button', { name: '已結束', exact: true }).click(); await p.waitForTimeout(200)
  await p.screenshot({ path: `/tmp/sd-${name}-end.png` })
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(600)
  ok(`${name} 結束後有轉回續訪按鈕`, await p.getByRole('button', { name: '轉回續訪，繼續拜訪他' }).count() === 1)
  await p.screenshot({ path: `/tmp/sd-${name}-ended.png` })
  await nav('續訪')
  for (const f of ['全部', '持續中', '已結束']) { const n = await filt(f); ok(`${name} 結束後 續訪/${f} 沒有吳小姐`, !n.includes('吳小姐')) }
  // 轉回續訪
  await nav('學生'); await filt('已結束'); await p.getByText('吳小姐').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '轉回續訪，繼續拜訪他' }).click(); await p.waitForTimeout(300)
  await p.screenshot({ path: `/tmp/sd-${name}-confirm.png` })
  await p.getByRole('button', { name: '轉回續訪', exact: true }).click(); await p.waitForTimeout(700)
  ok(`${name} 轉回後打開續訪頁`, await p.getByRole('button', { name: '重新開始聖經課程' }).count() === 1)
  await p.screenshot({ path: `/tmp/sd-${name}-back.png` })
  ok(`${name} 有下次探訪`, await p.getByText('下次探訪', { exact: true }).count() === 1)
  await nav('續訪'); { const n = await filt('持續中'); ok(`${name} 轉回後在持續中`, n.includes('吳小姐')) }
  await nav('學生'); { await filt('已結束'); ok(`${name} 學生列表標已轉回續訪`, await p.locator('ul li').getByText('已轉回續訪', { exact: true }).count() === 1, (await p.locator('ul li').allTextContents()).join(' | ')) }
  // 再編輯備註，不應該又被結束
  await p.getByText('吳小姐').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '編輯' }).click(); await p.waitForTimeout(400)
  await d.locator('textarea').last().fill('測試備註'); await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(500)
  await nav('續訪'); { const n = await filt('持續中'); ok(`${name} 改學生備註後仍在續訪`, n.includes('吳小姐')) }
  // 排程看得到
  await nav('首頁'); 
  await p.getByRole('button', { name: '排續訪／聖經課程' }).click(); await p.waitForTimeout(400)
  { const n = await d.locator('li b').allTextContents(); ok(`${name} 排課沒有吳小姐`, !n.includes('吳小姐'), n.join(',')) }
  await d.getByRole('button', { name: '續訪', exact: true }).click(); await p.waitForTimeout(200)
  { const n = await d.locator('li b').allTextContents(); ok(`${name} 排續訪有吳小姐、沒有許小姐周先生`, n.includes('吳小姐') && !n.includes('許小姐') && !n.includes('周先生'), n.join(',')) }
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(400)
  // 重新開始
  await nav('續訪'); await p.getByText('吳小姐').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '重新開始聖經課程' }).click(); await p.waitForTimeout(300)
  await p.getByRole('button', { name: '重新開始', exact: true }).click(); await p.waitForTimeout(600)
  ok(`${name} 重新開始後在學生頁進行中`, await p.getByRole('button', { name: '結束課程，轉回續訪' }).count() === 1)
  await nav('續訪'); { const n = await filt('全部'); ok(`${name} 重新開始後離開續訪`, !n.includes('吳小姐')) }
  // 從續訪轉成學生
  await filt('持續中'); await p.getByText('張伯伯').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /轉成聖經學生/ }).click(); await p.waitForTimeout(400)
  await d.getByRole('button', { name: '儲存' }).click(); await p.waitForTimeout(700)
  await nav('續訪'); { const n = await filt('全部'); ok(`${name} 轉換後離開續訪`, !n.includes('張伯伯')) }
  // 進行中直接轉回（一步）
  await nav('學生'); await filt('進行中'); await p.getByText('劉太太').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /目前在續訪|基本資料/ }).click(); await p.waitForTimeout(500)
  await p.screenshot({ path: `/tmp/sd-${name}-managed.png`, fullPage: true })
  ok(`${name} 學生基本資料頁不顯示下次探訪/刪除/不在家`, await p.getByText('下次探訪', { exact: true }).count() === 0 && await p.getByText('刪除這位續訪').count() === 0 && await p.getByRole('button', { name: '不在家', exact: true }).count() === 0)
  await p.getByRole('button', { name: '編輯' }).click(); await p.waitForTimeout(300)
  ok(`${name} 基本資料表單沒有狀態`, await d.getByText('下次預計探訪').count() === 0 && await d.getByRole('button', { name: '持續中' }).count() === 0)
  await d.getByRole('button', { name: '取消' }).click(); await p.waitForTimeout(300)
  await p.getByRole('button', { name: '聖經學生' }).first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '結束課程，轉回續訪' }).click(); await p.waitForTimeout(300)
  await p.getByRole('button', { name: '轉回續訪', exact: true }).click(); await p.waitForTimeout(700)
  await nav('續訪'); { const n = await filt('持續中'); ok(`${name} 進行中一步轉回`, n.includes('劉太太')) }
  await p.close()
}
console.log({ pass, fail }, 'errors', errs); await b.close()
