-- ============================================================
-- 傳道手帳：第二階段 續訪名單
-- 內容：contacts（續訪對象）、contact_visits（每次探訪紀錄）
-- 可以重複執行。請在 001、002 之後執行。
-- ============================================================

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  address text check (char_length(address) <= 200),
  area text check (char_length(area) <= 30),
  phone text check (char_length(phone) <= 60),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  first_contact_date date check (first_contact_date between date '2000-01-01' and date '2100-12-31'),
  next_visit_date date check (next_visit_date between date '2000-01-01' and date '2100-12-31'),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists contacts_user_next_idx on public.contacts (user_id, next_visit_date);
create index if not exists contacts_user_area_idx on public.contacts (user_id, area);

drop trigger if exists contacts_guard on public.contacts;
create trigger contacts_guard
  before insert or update on public.contacts
  for each row execute function public.guard_row();

-- 每次探訪是一筆獨立紀錄。
-- (contact_id, user_id) 一起參照 contacts：探訪紀錄只能掛在「自己的」續訪對象底下。
-- 刪除續訪對象時，探訪紀錄一起刪除（App 刪除前會先確認）。
create table if not exists public.contact_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid not null,
  visit_date date not null check (visit_date between date '2000-01-01' and date '2100-12-31'),
  discussion text check (char_length(discussion) <= 2000),
  scripture text check (char_length(scripture) <= 200),
  reaction text check (char_length(reaction) <= 1000),
  follow_up_plan text check (char_length(follow_up_plan) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete cascade
);
create index if not exists contact_visits_contact_idx on public.contact_visits (contact_id, visit_date desc);
create index if not exists contact_visits_user_idx on public.contact_visits (user_id);

-- 探訪日期不能是未來（台灣比 UTC 快 8 小時，多留 1 天緩衝）
create or replace function public.check_visit_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visit_date > current_date + 1 then
    raise exception '探訪日期不能是未來' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_visit_date() from public, anon, authenticated;

drop trigger if exists contact_visits_guard on public.contact_visits;
create trigger contact_visits_guard
  before insert or update on public.contact_visits
  for each row execute function public.guard_row();
drop trigger if exists contact_visits_date on public.contact_visits;
create trigger contact_visits_date
  before insert or update on public.contact_visits
  for each row execute function public.check_visit_date();

-- ---------- 權限 ----------
revoke all on public.contacts, public.contact_visits from anon, authenticated;

grant select, delete on public.contacts to authenticated;
grant insert (id, name, address, area, phone, notes, status, first_contact_date, next_visit_date, lat, lng) on public.contacts to authenticated;
grant update (name, address, area, phone, notes, status, first_contact_date, next_visit_date, lat, lng) on public.contacts to authenticated;

grant select, delete on public.contact_visits to authenticated;
grant insert (id, contact_id, visit_date, discussion, scripture, reaction, follow_up_plan) on public.contact_visits to authenticated;
-- contact_id 不給改：探訪紀錄不能搬到別的對象底下
grant update (visit_date, discussion, scripture, reaction, follow_up_plan) on public.contact_visits to authenticated;

-- ---------- RLS ----------
alter table public.contacts enable row level security;
alter table public.contact_visits enable row level security;

drop policy if exists "own contacts read" on public.contacts;
create policy "own contacts read" on public.contacts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own contacts insert" on public.contacts;
create policy "own contacts insert" on public.contacts
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own contacts update" on public.contacts;
create policy "own contacts update" on public.contacts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own contacts delete" on public.contacts;
create policy "own contacts delete" on public.contacts
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own visits read" on public.contact_visits;
create policy "own visits read" on public.contact_visits
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own visits insert" on public.contact_visits;
create policy "own visits insert" on public.contact_visits
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.contacts c where c.id = contact_id and c.user_id = (select auth.uid()))
  );
drop policy if exists "own visits update" on public.contact_visits;
create policy "own visits update" on public.contact_visits
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own visits delete" on public.contact_visits;
create policy "own visits delete" on public.contact_visits
  for delete to authenticated using (user_id = (select auth.uid()));
