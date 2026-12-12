-- ============================================================
-- 傳道手帳 Ministry Journal — 第一階段資料庫
-- 內容：profiles、ministry_entries（傳道時間）、service_year_goals（年度目標）、monthly_reports（月報告）
-- 這個檔案可以重複執行，不會刪掉已經存在的資料。
-- ============================================================

-- ---------- 共用：自動更新 updated_at，且不能竄改擁有者與建立時間 ----------
create or replace function public.guard_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- profiles：個人設定 ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 50),
  timezone text not null default 'Asia/Taipei' check (char_length(timezone) <= 64),
  created_at timestamptz not null default now()
);

-- 新帳號建立時，自動建一筆 profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 已經存在的帳號補建 profile
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- ---------- ministry_entries：每一次傳道是一筆獨立紀錄 ----------
create table if not exists public.ministry_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null check (entry_date between date '2000-01-01' and date '2100-12-31'),
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 1440),
  notes text check (char_length(notes) <= 500),
  planned boolean not null default false,
  -- 類別：ministry 傳道；bethel 伯特利服務、other 其他服務（折抵，分開統計，不加進傳道）
  category text not null default 'ministry' check (category in ('ministry', 'bethel', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ministry_entries_user_date_idx
  on public.ministry_entries (user_id, entry_date);

-- 已完成的紀錄不能是未來日期（規劃可以）。
-- 資料庫用 UTC，台灣時間比 UTC 快 8 小時，所以多留 1 天緩衝，主要檢查在 App 端。
create or replace function public.check_entry_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.planned and new.entry_date > current_date + 1 then
    raise exception '已完成的紀錄不能是未來日期' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists ministry_entries_guard on public.ministry_entries;
create trigger ministry_entries_guard
  before insert or update on public.ministry_entries
  for each row execute function public.guard_row();

drop trigger if exists ministry_entries_date on public.ministry_entries;
create trigger ministry_entries_date
  before insert or update on public.ministry_entries
  for each row execute function public.check_entry_date();

-- ---------- service_year_goals：每個傳道年度一個目標 ----------
-- service_year 用開始的年份：2026 代表 2026/09/01 – 2027/08/31
create table if not exists public.service_year_goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  service_year integer not null check (service_year between 2000 and 2100),
  goal_hours integer not null check (goal_hours between 1 and 2000),
  include_credit boolean not null default false, -- 目標進度是否算入折抵時數
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, service_year)
);

drop trigger if exists service_year_goals_guard on public.service_year_goals;
create trigger service_year_goals_guard
  before insert or update on public.service_year_goals
  for each row execute function public.guard_row();

-- ---------- monthly_reports：每月報告（聖經學生數、是否已交） ----------
-- month 一律存該月 1 日，例如 2026-11-01 代表 2026 年 11 月
create table if not exists public.monthly_reports (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1 and month between date '2000-01-01' and date '2100-12-01'),
  bible_studies integer not null default 0 check (bible_studies between 0 and 99),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

drop trigger if exists monthly_reports_guard on public.monthly_reports;
create trigger monthly_reports_guard
  before insert or update on public.monthly_reports
  for each row execute function public.guard_row();

-- ============================================================
-- 權限：先全部收回，再只給需要的欄位
-- ============================================================
revoke all on public.profiles, public.ministry_entries, public.service_year_goals, public.monthly_reports from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, timezone) on public.profiles to authenticated;

grant select, delete on public.ministry_entries to authenticated;
grant insert (id, entry_date, duration_minutes, notes, planned, category) on public.ministry_entries to authenticated;
grant update (entry_date, duration_minutes, notes, planned, category) on public.ministry_entries to authenticated;

grant select, delete on public.service_year_goals to authenticated;
grant insert (service_year, goal_hours, include_credit) on public.service_year_goals to authenticated;
grant update (service_year, goal_hours, include_credit) on public.service_year_goals to authenticated;

grant select, delete on public.monthly_reports to authenticated;
grant insert (month, bible_studies, sent_at) on public.monthly_reports to authenticated;
grant update (month, bible_studies, sent_at) on public.monthly_reports to authenticated;

-- ============================================================
-- Row Level Security：每個人只能讀寫自己的資料
-- ============================================================
alter table public.profiles enable row level security;
alter table public.ministry_entries enable row level security;
alter table public.service_year_goals enable row level security;
alter table public.monthly_reports enable row level security;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "own entries read" on public.ministry_entries;
create policy "own entries read" on public.ministry_entries
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own entries insert" on public.ministry_entries;
create policy "own entries insert" on public.ministry_entries
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own entries update" on public.ministry_entries;
create policy "own entries update" on public.ministry_entries
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own entries delete" on public.ministry_entries;
create policy "own entries delete" on public.ministry_entries
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own goals read" on public.service_year_goals;
create policy "own goals read" on public.service_year_goals
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own goals insert" on public.service_year_goals;
create policy "own goals insert" on public.service_year_goals
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own goals update" on public.service_year_goals;
create policy "own goals update" on public.service_year_goals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own goals delete" on public.service_year_goals;
create policy "own goals delete" on public.service_year_goals
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own reports read" on public.monthly_reports;
create policy "own reports read" on public.monthly_reports
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own reports insert" on public.monthly_reports;
create policy "own reports insert" on public.monthly_reports
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own reports update" on public.monthly_reports;
create policy "own reports update" on public.monthly_reports
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own reports delete" on public.monthly_reports;
create policy "own reports delete" on public.monthly_reports
  for delete to authenticated using (user_id = (select auth.uid()));

-- ============================================================
-- 刪除帳號：只能刪自己，所有資料會跟著一起刪除（on delete cascade）
-- ============================================================
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception '尚未登入' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

revoke execute on function public.guard_row() from public, anon, authenticated;
revoke execute on function public.check_entry_date() from public, anon, authenticated;
