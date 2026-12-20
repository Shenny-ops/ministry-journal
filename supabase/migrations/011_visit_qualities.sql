-- ============================================================
-- 傳道手帳：探訪紀錄加「觀察到對方的美好特質」
-- 可以重複執行。請在 001～010 之後執行。
-- ============================================================
alter table public.contact_visits add column if not exists qualities text;

do $$ begin
  alter table public.contact_visits add constraint contact_visits_qualities_len check (char_length(qualities) <= 200);
exception when duplicate_object then null; end $$;

grant insert (id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan, not_home, qualities) on public.contact_visits to authenticated;
grant update (visit_date, discussion, scripture, reaction, follow_up_plan, not_home, qualities) on public.contact_visits to authenticated;
