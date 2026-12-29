-- ============================================================
-- 傳道手帳：傳道地點（跟著某一筆傳道時間或規劃），以及傳道前／後要去的續訪順序
-- 可以重複執行。請在 001～011 之後執行。
-- ============================================================

-- 讓地點可以用（紀錄 id＋本人）一起參照，確保只能掛在自己的紀錄上
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ministry_entries_id_user_key' and conrelid = 'public.ministry_entries'::regclass) then
    alter table public.ministry_entries add constraint ministry_entries_id_user_key unique (id, user_id);
  end if;
end $$;

create table if not exists public.entry_places (
  -- 一筆時間最多一個地點；時間刪掉，地點一起刪；時間改日期，地點自然跟著
  entry_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place text not null check (char_length(btrim(place)) between 1 and 200),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  geo_source text check (geo_source in ('gps', 'address')),
  -- 傳道前先去的人；其他排在這天的人都算傳道後
  before_ids uuid[] not null default '{}' check (cardinality(before_ids) <= 50),
  -- 自己用箭頭排過的順序；空的代表自動排
  fixed_order uuid[] not null default '{}' check (cardinality(fixed_order) <= 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 緯度、經度要一起有或一起沒有
  constraint entry_places_pos check ((lat is null) = (lng is null)),
  foreign key (entry_id, user_id) references public.ministry_entries (id, user_id) on delete cascade
);
create index if not exists entry_places_user_idx on public.entry_places (user_id, updated_at desc);

drop trigger if exists entry_places_guard on public.entry_places;
create trigger entry_places_guard
  before insert or update on public.entry_places
  for each row execute function public.guard_row();

-- ---------- 權限：先全部收回，再逐欄給 ----------
revoke all on public.entry_places from anon, authenticated;
grant select, delete on public.entry_places to authenticated;
grant insert (entry_id, place, lat, lng, geo_source, before_ids, fixed_order) on public.entry_places to authenticated;
-- entry_id 不給改：地點不能搬到別筆紀錄
grant update (place, lat, lng, geo_source, before_ids, fixed_order) on public.entry_places to authenticated;

-- ---------- RLS：只有本人 ----------
alter table public.entry_places enable row level security;

drop policy if exists "own places read" on public.entry_places;
create policy "own places read" on public.entry_places
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own places insert" on public.entry_places;
create policy "own places insert" on public.entry_places
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.ministry_entries e where e.id = entry_id and e.user_id = (select auth.uid()))
  );
drop policy if exists "own places update" on public.entry_places;
create policy "own places update" on public.entry_places
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own places delete" on public.entry_places;
create policy "own places delete" on public.entry_places
  for delete to authenticated using (user_id = (select auth.uid()));
