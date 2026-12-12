-- ============================================================
-- 傳道手帳：續訪位置來源（gps＝在門口記下、address＝用地址估算）
-- 可以重複執行。請在 001～005 之後執行。
-- ============================================================
alter table public.contacts add column if not exists geo_source text;

do $$ begin
  alter table public.contacts add constraint contacts_geo_source_check check (geo_source in ('gps', 'address'));
exception when duplicate_object then null; end $$;

-- 之前記下的位置都是在門口用 GPS 記的
update public.contacts set geo_source = 'gps' where lat is not null and geo_source is null;

grant insert (id, name, address, area, phone, notes, status, first_contact_date, next_visit_date, lat, lng, geo_source) on public.contacts to authenticated;
grant update (name, address, area, phone, notes, status, first_contact_date, next_visit_date, lat, lng, geo_source) on public.contacts to authenticated;
