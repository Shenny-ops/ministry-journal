-- ============================================================
-- 傳道手帳：備份提醒（記錄上次備份時間）
-- 可以重複執行。請在 001_phase1.sql 之後執行。
-- ============================================================
alter table public.profiles add column if not exists last_backup_at timestamptz;

revoke update on public.profiles from authenticated;
grant update (display_name, timezone, last_backup_at) on public.profiles to authenticated;
