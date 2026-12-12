-- ============================================================
-- 傳道手帳：聖經課程手動加排／改期（時間不固定的學生）
-- 可以重複執行。請在 001～009 之後執行。
-- ============================================================
alter table public.bible_students add column if not exists extra_dates date[] not null default '{}';

do $$ begin
  alter table public.bible_students add constraint bible_students_extra_dates_max check (cardinality(extra_dates) <= 200);
exception when duplicate_object then null; end $$;

grant update (start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates, extra_dates) on public.bible_students to authenticated;
grant insert (id, contact_id, start_date, study_material, current_progress, frequency, notes, status, next_session_date, skip_dates, extra_dates) on public.bible_students to authenticated;
