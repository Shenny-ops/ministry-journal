# 開發筆記（給下一次接手的人或 AI）

## 結構
- React + TypeScript + Vite + Tailwind v4；Supabase（Auth、Postgres、RLS）；推到 `main` 就由 GitHub Actions 檢查型別、建置並部署到 GitHub Pages。
- `src/data/` 讀寫資料庫、`src/lib/` 純計算、`src/pages/` 四個分頁、`src/components/` 表單與卡片。
- 版本號在 `src/pages/Settings.tsx` 的 `APP_VERSION`，每次上線要改。

## 資料庫
- SQL 在 `supabase/migrations/`，依編號、可重複執行，由使用者自己貼到 SQL Editor 執行（目前到 013）。
- 新表一律：先 `revoke all`，再逐欄 `grant`；開 RLS；用 `auth.uid()` 驗證；掛 `guard_row()`。
- 新功能要能在「SQL 還沒跑」時不影響其他功能（`isMissingTable()`；預覽用 `#nosql` 模擬）。

## 規則
- 聖經學生只在「聖經學生」管理；`inVisitList()` 決定誰出現在續訪。
- 每月目標看 `src/lib/goals.ts`；路線排序看 `src/lib/route.ts`。
- 導航優先用在門口記下的位置（`geo_source = 'gps'`），其次用地址文字。

## 測試（全部用假資料）
- 預覽：`node preview/build.mjs`，輸出 `preview/out/index.html`；新圖示要同時加到 `src/components/icons.ts` 和 `preview/lucide-shim.ts`。
- 畫面流程：`node tests/preview/<名稱>.mjs`（Playwright）；計算：`node tests/route.test.mjs`、`node tests/goals.test.mjs`。
- 資料庫安全：`bash tests/db.sh`（本機 Postgres，埠 5544），目前 137/137。
- 測試檔裡的路徑是 `/home/claude/mj`，換環境要改。

## 待辦想法
- 存地址時如果查不到路名，提醒「導航可能會帶錯」（使用者還沒回覆要不要做）。
