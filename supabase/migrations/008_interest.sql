-- ============================================================
-- 傳道手帳：續訪的興趣程度（0～5 顆星）
-- 可以重複執行。請在 001～007 之後執行。
-- ============================================================
alter table public.contacts add column if not exists interest smallint not null default 0;

do $$ begin
  alter table public.contacts add constraint contacts_interest_check check (interest between 0 and 5);
exception when duplicate_object then null; end $$;

grant insert (id, name, address, area, phone, notes, status, interest, first_contact_date, next_visit_date, lat, lng, geo_source) on public.contacts to authenticated;
grant update (name, address, area, phone, notes, status, interest, first_contact_date, next_visit_date, lat, lng, geo_source) on public.contacts to authenticated;
