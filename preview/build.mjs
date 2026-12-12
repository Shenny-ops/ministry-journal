import * as esbuild from '/opt/npm-tools/node_modules/esbuild/lib/main.js'
import { compile } from '/opt/npm-tools/node_modules/tailwindcss/dist/lib.mjs'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const NM = '/opt/npm-tools/node_modules'

// 1) JS
const res = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.tsx')], bundle: true, write: false, format: 'iife', minify: true, jsx: 'automatic',
  define: { 'import.meta.env.VITE_SUPABASE_URL': '"https://preview.local"', 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"sb_publishable_preview"', 'import.meta.env.PROD': 'false', 'process.env.NODE_ENV': '"production"' },
  alias: { '@supabase/supabase-js': path.join(root, 'preview/fake-supabase.ts'), 'lucide-react': path.join(root, 'preview/lucide-shim.ts') },
  nodePaths: [NM], loader: { '.css': 'empty' }, logLevel: 'error',
})
const js = res.outputFiles[0].text

// 2) Tailwind
const cssSrc = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8')
const compiler = await compile(cssSrc, {
  base: root,
  loadStylesheet: async (id) => {
    const map = { tailwindcss: 'index.css', 'tailwindcss/preflight': 'preflight.css', 'tailwindcss/theme': 'theme.css', 'tailwindcss/utilities': 'utilities.css' }
    const file = path.join(NM, 'tailwindcss', map[id] ?? id.replace('tailwindcss/', ''))
    return { path: file, base: path.dirname(file), content: fs.readFileSync(file, 'utf8') }
  },
})
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const text = walk(path.join(root, 'src')).filter(f => f.endsWith('.tsx') || f.endsWith('.ts')).map(f => fs.readFileSync(f, 'utf8')).join('\n')
const candidates = new Set(text.match(/[A-Za-z0-9_\-:/.\[\]%!#(),]+/g))
const css = compiler.build([...candidates])

const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>傳道手帳 預覽</title>
<meta name="claude:search" content="個人傳道紀錄 App 的手機預覽：首頁是月曆，點日期就能加上傳道時數，今天可以直接按 +15m、+30m、+1h 記錄；統計頁顯示 9 月到隔年 8 月傳道年度的每月時數長條圖。焦糖棕、鼠尾草綠、米杏色的溫暖手帳風格。">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;700&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body><div style="position:sticky;top:0;z-index:60;background:#D9CBB5;color:#3F2E22;font-size:12px;text-align:center;padding:4px">預覽模式：全部是假資料，重新整理會回到原樣</div>
<div id="root"></div><script>${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`
fs.mkdirSync(path.join(root, 'preview/out'), { recursive: true })
fs.writeFileSync(path.join(root, 'preview/out/index.html'), html)
console.log('built', (html.length / 1024).toFixed(0) + ' KB')
