-- ============================================================
-- 傳道手帳：第三階段 聖經學生
-- 內容：bible_students（學生資料）、study_sessions（每次課程紀錄）
-- 可以重複執行。請在 001、002、003 之後執行。
-- ============================================================

-- 學生的姓名、地址、電話都在 contacts 上：從續訪轉成學生時，不會重複建立聯絡人，
-- 原本的探訪紀錄也都保留。一位續訪對象最多對應一筆學生資料。
-- 刪除續訪對象前必須先刪除學生資料（on delete restrict），避免不小心刪掉課程紀錄。
create table if not exists public.bible_students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid not null,
  start_date date not null check (start_date between date '2000-01-01' and date '2100-12-31'),
  study_material text check (char_length(study_material) <= 100),
  current_progress text check (char_length(current_progress) <= 100),
  frequency text check (char_length(frequency) <= 50),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  next_session_date date check (next_session_date between date '2000-01-01' and date '2100-12-31'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contact_id),
  unique (id, user_id),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete restrict
);
create index if not exists bible_students_user_idx on public.bible_students (user_id, next_session_date);

drop trigger if exists bible_students_guard on public.bible_students;
create trigger bible_students_guard
  before insert or update on public.bible_students
  for each row execute function public.guard_row();

-- 每次聖經課程是一筆獨立紀錄；刪除學生資料時一起刪除
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  student_id uuid not null,
  session_date date not null check (session_date between date '2000-01-01' and date '2100-12-31'),
  material text check (char_length(material) <= 100),
  content text check (char_length(content) <= 2000),
  progress text check (char_length(progress) <= 100),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, user_id) references public.bible_students (id, user_id) on delete cascade
);
create index if not exists study_sessions_student_idx on public.study_sessions (student_id, session_date desc);
create index if not exists study_sessions_user_date_idx on public.study_sessions (user_id, session_date);

create or replace function public.check_session_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.session_date > current_date + 1 then
    raise exception '課程日期不能是未來' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_session_date() from public, anon, authenticated;

drop trigger if exists study_sessions_guard on public.study_sessions;
create trigger study_sessions_guard
  before insert or update on public.study_sessions
  for each row execute function public.guard_row();
drop trigger if exists study_sessions_date on public.study_sessions;
create trigger study_sessions_date
  before insert or update on public.study_sessions
  for each row execute function public.check_session_date();

-- 月報告的聖經學生數：留空（null）代表用自動計算
alter table public.monthly_reports alter column bible_studies drop not null;
alter table public.monthly_reports alter column bible_studies drop default;

-- ---------- 權限 ----------
revoke all on public.bible_students, public.study_sessions from anon, authenticated;

grant select, delete on public.bible_students to authenticated;
grant insert (id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date) on public.bible_students to authenticated;
-- contact_id 不給改：學生資料不能換到別的聯絡人
grant update (start_date, study_material, current_progress, frequency, notes, status, next_session_date) on public.bible_students to authenticated;

grant select, delete on public.study_sessions to authenticated;
grant insert (id, student_id, session_date, material, content, progress, notes) on public.study_sessions to authenticated;
grant update (session_date, material, content, progress, notes) on public.study_sessions to authenticated;

-- ---------- RLS ----------
alter table public.bible_students enable row level security;
alter table public.study_sessions enable row level security;

drop policy if exists "own students read" on public.bible_students;
create policy "own students read" on public.bible_students
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own students insert" on public.bible_students;
create policy "own students insert" on public.bible_students
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.contacts c where c.id = contact_id and c.user_id = (select auth.uid()))
  );
drop policy if exists "own students update" on public.bible_students;
create policy "own students update" on public.bible_students
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own students delete" on public.bible_students;
create policy "own students delete" on public.bible_students
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own sessions read" on public.study_sessions;
create policy "own sessions read" on public.study_sessions
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own sessions insert" on public.study_sessions;
create policy "own sessions insert" on public.study_sessions
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.bible_students s where s.id = student_id and s.user_id = (select auth.uid()))
  );
drop policy if exists "own sessions update" on public.study_sessions;
create policy "own sessions update" on public.study_sessions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own sessions delete" on public.study_sessions;
create policy "own sessions delete" on public.study_sessions
  for delete to authenticated using (user_id = (select auth.uid()));
