# 傳道手帳 Ministry Journal

個人傳道紀錄 App：月曆記錄傳道時間（可規劃未來）、伯特利／其他服務折抵分開統計、傳道年度統計與目標、每月報告。

- 前端：React + TypeScript + Vite + Tailwind CSS
- 資料：Supabase（Auth、Postgres、RLS）
- 部署：GitHub Actions → GitHub Pages

資料庫：依序在 Supabase SQL Editor 執行 `supabase/migrations/` 裡的檔案。安全說明見 `docs/SECURITY.md`。
