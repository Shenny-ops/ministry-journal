-- ============================================================
-- 傳道手帳：聖經課程請假（跳過某一次，之後節奏不變）
-- 可以重複執行。請在 001～004 之後執行。
-- ============================================================
alter table public.bible_students add column if not exists skip_dates date[] not null default '{}';

do $$ begin
  alter table public.bible_students add constraint bible_students_skip_dates_max check (cardinality(skip_dates) <= 200);
exception when duplicate_object then null; end $$;

grant update (start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates) on public.bible_students to authenticated;
grant insert (id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates) on public.bible_students to authenticated;
