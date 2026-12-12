# 安全說明

- 前端只用 Supabase Publishable key；偵測到 secret / service_role key 會拒絕啟動。
- 所有資料表都開 RLS，每個 policy 都檢查 `user_id = auth.uid()`。
- 權限先全部收回，再逐欄給；user_id、created_at 不能寫入或修改。
- 未登入（anon）沒有任何資料表權限。
- 刪除帳號用 `delete_my_account()`，只能刪自己，資料會跟著一起刪除。

## 測試結果（本機模擬 Supabase，2026/12/12）

`supabase/tests/security_test.sql`：100/100 PASS（001～009），涵蓋本人讀寫、防重複、時間與日期檢查、備份時間、還原批次新增、續訪與探訪紀錄（不能掛到別人的對象、刪除對象連帶刪除探訪）、聖經學生與課程（轉換不重複、不能轉別人的續訪、有學生時不能直接刪續訪、刪學生保留續訪）、
類別檢查、冒名、跨帳號讀寫刪、未登入、月報告、刪除帳號後無殘留資料。
