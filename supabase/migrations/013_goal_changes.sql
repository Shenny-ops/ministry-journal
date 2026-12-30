-- ============================================================
-- 傳道手帳：每月目標（可以從某個月開始改，之後一直沿用，直到下一次改變）
-- 可以重複執行。請在 001 之後執行。原本的年度目標不會動到。
-- ============================================================

create table if not exists public.goal_changes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 從哪個月開始，一律存那個月的 1 號
  from_month date not null check (extract(day from from_month) = 1 and from_month between date '2000-01-01' and date '2100-12-01'),
  -- 每月幾小時；0 代表從這個月起不設目標
  month_hours numeric(5, 1) not null check (month_hours between 0 and 744),
  include_credit boolean not null default false, -- 進度是否算入折抵時數
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, from_month)
);

drop trigger if exists goal_changes_guard on public.goal_changes;
create trigger goal_changes_guard
  before insert or update on public.goal_changes
  for each row execute function public.guard_row();

-- ---------- 權限：先全部收回，再逐欄給 ----------
revoke all on public.goal_changes from anon, authenticated;
grant select, delete on public.goal_changes to authenticated;
grant insert (from_month, month_hours, include_credit) on public.goal_changes to authenticated;
grant update (from_month, month_hours, include_credit) on public.goal_changes to authenticated;

-- ---------- RLS：只有本人 ----------
alter table public.goal_changes enable row level security;

drop policy if exists "own goal changes read" on public.goal_changes;
create policy "own goal changes read" on public.goal_changes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own goal changes insert" on public.goal_changes;
create policy "own goal changes insert" on public.goal_changes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own goal changes update" on public.goal_changes;
create policy "own goal changes update" on public.goal_changes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own goal changes delete" on public.goal_changes;
create policy "own goal changes delete" on public.goal_changes
  for delete to authenticated using (user_id = (select auth.uid()));
