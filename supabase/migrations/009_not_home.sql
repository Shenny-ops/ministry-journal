-- ============================================================
-- 傳道手帳：續訪「不在家」紀錄
-- 可以重複執行。請在 001～008 之後執行。
-- ============================================================
alter table public.contact_visits add column if not exists not_home boolean not null default false;

grant insert (id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home) on public.contact_visits to authenticated;
grant update (visit_date, discussion, scripture, reaction, follow_up_plan, not_home) on public.contact_visits to authenticated;
