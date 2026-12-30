\set QUIET on
\pset format unaligned
\pset tuples_only on
create temp table results (name text, ok boolean);
grant all on results to anon, authenticated;
create or replace function pg_temp.expect_ok(name text, sql text) returns void language plpgsql as $$
begin execute sql; insert into results values (name, true);
exception when others then insert into results values (name || ' → ' || sqlerrm, false); end $$;
create or replace function pg_temp.expect_fail(name text, sql text) returns void language plpgsql as $$
begin execute sql; insert into results values (name || ' (應該被擋卻成功)', false);
exception when others then insert into results values (name, true); end $$;
create or replace function pg_temp.expect_rows(name text, sql text, n int) returns void language plpgsql as $$
declare c int; begin execute 'select count(*) from (' || sql || ') x' into c;
insert into results values (name || case when c<>n then ' (得到 '||c||' 筆)' else '' end, c = n);
exception when others then insert into results values (name || ' → ' || sqlerrm, n = 0); end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 本人
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_ok('本人新增傳道紀錄', $q$insert into ministry_entries (id, entry_date, duration_minutes) values ('aaaaaaaa-0000-0000-0000-000000000001', current_date, 90)$q$);
select pg_temp.expect_rows('90 分鐘正確存成 90', $q$select 1 from ministry_entries where duration_minutes = 90$q$, 1);
select pg_temp.expect_ok('同一天第二筆（不覆蓋）', $q$insert into ministry_entries (entry_date, duration_minutes) values (current_date, 30)$q$);
select pg_temp.expect_rows('同一天有 2 筆', $q$select 1 from ministry_entries where entry_date = current_date$q$, 2);
select pg_temp.expect_fail('同一個 id 重送被擋（防重複）', $q$insert into ministry_entries (id, entry_date, duration_minutes) values ('aaaaaaaa-0000-0000-0000-000000000001', current_date, 90)$q$);
select pg_temp.expect_fail('0 分鐘被擋', $q$insert into ministry_entries (entry_date, duration_minutes) values (current_date, 0)$q$);
select pg_temp.expect_fail('負數被擋', $q$insert into ministry_entries (entry_date, duration_minutes) values (current_date, -30)$q$);
select pg_temp.expect_fail('已完成紀錄不能是未來日期', $q$insert into ministry_entries (entry_date, duration_minutes) values (current_date + 10, 60)$q$);
select pg_temp.expect_ok('未來日期可以存成規劃', $q$insert into ministry_entries (entry_date, duration_minutes, planned) values (current_date + 10, 60, true)$q$);
select pg_temp.expect_fail('未來規劃不能直接改成已完成', $q$update ministry_entries set planned = false where entry_date = current_date + 10$q$);
select pg_temp.expect_ok('其他服務（折抵）類別', $q$insert into ministry_entries (entry_date, duration_minutes, category) values (current_date, 240, 'other')$q$);
select pg_temp.expect_ok('休假類別', $q$insert into ministry_entries (entry_date, duration_minutes, category, planned) values (current_date + 3, 480, 'leave', true)$q$);
select pg_temp.expect_fail('舊的伯特利類別已改成其他服務', $q$insert into ministry_entries (entry_date, duration_minutes, category) values (current_date, 60, 'bethel')$q$);
select pg_temp.expect_fail('不存在的類別被擋', $q$insert into ministry_entries (entry_date, duration_minutes, category) values (current_date, 60, 'xxx')$q$);
select pg_temp.expect_fail('不能冒名別人（user_id）', $q$insert into ministry_entries (user_id, entry_date, duration_minutes) values ('22222222-2222-2222-2222-222222222222', current_date, 60)$q$);
select pg_temp.expect_fail('不能改 user_id 欄位', $q$update ministry_entries set user_id = '22222222-2222-2222-2222-222222222222'$q$);
select pg_temp.expect_ok('本人修改時間', $q$update ministry_entries set duration_minutes = 120 where id = 'aaaaaaaa-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('設定年度目標', $q$insert into service_year_goals (service_year, goal_hours) values (2026, 600) on conflict (user_id, service_year) do update set goal_hours = excluded.goal_hours$q$);
select pg_temp.expect_ok('修改年度目標（upsert）', $q$insert into service_year_goals (service_year, goal_hours, include_credit) values (2026, 400, true) on conflict (user_id, service_year) do update set goal_hours = excluded.goal_hours, include_credit = excluded.include_credit$q$);
select pg_temp.expect_rows('目標只有一筆且為 400', $q$select 1 from service_year_goals where goal_hours = 400$q$, 1);
select pg_temp.expect_fail('目標 0 小時被擋', $q$insert into service_year_goals (service_year, goal_hours) values (2027, 0)$q$);

-- 每月目標（013）
select pg_temp.expect_ok('從三月開始每月 100 小時', $q$insert into goal_changes (from_month, month_hours) values ('2027-03-01', 100)$q$);
select pg_temp.expect_ok('同一個月再改（upsert）', $q$insert into goal_changes (from_month, month_hours, include_credit) values ('2027-03-01', 70.5, true) on conflict (user_id, from_month) do update set from_month = excluded.from_month, month_hours = excluded.month_hours, include_credit = excluded.include_credit$q$);
select pg_temp.expect_rows('同一個月只有一筆', $q$select 1 from goal_changes where month_hours = 70.5 and include_credit$q$, 1);
select pg_temp.expect_ok('0 代表之後不設目標', $q$insert into goal_changes (from_month, month_hours) values ('2027-09-01', 0)$q$);
select pg_temp.expect_fail('不是 1 號被擋', $q$insert into goal_changes (from_month, month_hours) values ('2027-04-02', 50)$q$);
select pg_temp.expect_fail('負的目標被擋', $q$insert into goal_changes (from_month, month_hours) values ('2027-05-01', -1)$q$);
select pg_temp.expect_fail('超過一個月的時數被擋', $q$insert into goal_changes (from_month, month_hours) values ('2027-05-01', 745)$q$);
select pg_temp.expect_fail('每月目標不能冒名別人', $q$insert into goal_changes (user_id, from_month, month_hours) values ('22222222-2222-2222-2222-222222222222', '2027-05-01', 50)$q$);
select pg_temp.expect_fail('每月目標不能改 user_id', $q$update goal_changes set user_id = '22222222-2222-2222-2222-222222222222'$q$);
select pg_temp.expect_rows('本人讀得到自己的 profile', $q$select 1 from profiles$q$, 1);
select pg_temp.expect_ok('本人改名字', $q$update profiles set display_name = '心萱'$q$);
select pg_temp.expect_ok('本人記錄備份時間', $q$update profiles set last_backup_at = now()$q$);
select pg_temp.expect_rows('讀得到備份時間', $q$select 1 from profiles where last_backup_at is not null$q$, 1);
select pg_temp.expect_fail('不能改 profile 的 id', $q$update profiles set id = '22222222-2222-2222-2222-222222222222'$q$);
select pg_temp.expect_ok('還原：一次新增多筆（保留原 id）', $q$insert into ministry_entries (id, entry_date, duration_minutes, category) values ('bbbbbbbb-0000-0000-0000-000000000001', '2025-05-01', 60, 'ministry'), ('bbbbbbbb-0000-0000-0000-000000000002', '2025-05-02', 30, 'other')$q$);
delete from ministry_entries where id::text like 'bbbbbbbb%';

select pg_temp.expect_ok('新增月報告（upsert）', $q$insert into monthly_reports (month, bible_studies) values ('2026-11-01', 2) on conflict (user_id, month) do update set bible_studies = excluded.bible_studies$q$);
select pg_temp.expect_ok('標記已交', $q$insert into monthly_reports (month, bible_studies, sent_at) values ('2026-11-01', 3, now()) on conflict (user_id, month) do update set bible_studies = excluded.bible_studies, sent_at = excluded.sent_at$q$);
select pg_temp.expect_rows('月報告只有一筆', $q$select 1 from monthly_reports where bible_studies = 3 and sent_at is not null$q$, 1);
select pg_temp.expect_fail('月份不是 1 號被擋', $q$insert into monthly_reports (month) values ('2026-11-15')$q$);
select pg_temp.expect_fail('聖經學生負數被擋', $q$insert into monthly_reports (month, bible_studies) values ('2026-10-01', -1)$q$);

select pg_temp.expect_ok('新增續訪對象', $q$insert into contacts (id, name, address, area) values ('cccccccc-0000-0000-0000-000000000001', '王太太', '桃園市桃園區中正路100號', '桃園區')$q$);
select pg_temp.expect_fail('續訪姓名不能空白', $q$insert into contacts (name) values ('   ')$q$);
select pg_temp.expect_fail('不存在的狀態被擋', $q$insert into contacts (name, status) values ('x', 'zzz')$q$);
select pg_temp.expect_ok('記下位置', $q$update contacts set lat = 24.99, lng = 121.31, geo_source = 'gps' where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('用地址估算位置', $q$update contacts set geo_source = 'address' where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('不存在的位置來源被擋', $q$update contacts set geo_source = 'xxx' where id = 'cccccccc-0000-0000-0000-000000000001'$q$);

-- 傳道地點（012）
select pg_temp.expect_ok('準備：三週後的規劃', $q$insert into ministry_entries (id, entry_date, duration_minutes, planned) values ('ffffffff-0000-0000-0000-000000000001', current_date + 21, 120, true)$q$);
select pg_temp.expect_ok('規劃加上傳道地點', $q$insert into entry_places (entry_id, place) values ('ffffffff-0000-0000-0000-000000000001', '桃園市中壢區測試路1號')$q$);
select pg_temp.expect_fail('一筆規劃只能有一個地點', $q$insert into entry_places (entry_id, place) values ('ffffffff-0000-0000-0000-000000000001', '別的地方')$q$);
select pg_temp.expect_fail('傳道地點不能空白', $q$insert into entry_places (entry_id, place) values ('aaaaaaaa-0000-0000-0000-000000000001', '  ')$q$);
select pg_temp.expect_fail('不能掛在不存在的紀錄', $q$insert into entry_places (entry_id, place) values (gen_random_uuid(), 'x')$q$);
select pg_temp.expect_fail('只有緯度沒有經度被擋', $q$update entry_places set lat = 24.9 where entry_id = 'ffffffff-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('記下地點位置', $q$update entry_places set lat = 24.9, lng = 121.2, geo_source = 'gps' where entry_id = 'ffffffff-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('存傳道前的人和順序', $q$update entry_places set before_ids = array['cccccccc-0000-0000-0000-000000000001']::uuid[], fixed_order = array['cccccccc-0000-0000-0000-000000000001']::uuid[] where entry_id = 'ffffffff-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('順序名單過長被擋', $q$update entry_places set fixed_order = array_fill(gen_random_uuid(), array[51])$q$);
select pg_temp.expect_fail('傳道地點不能冒名別人', $q$insert into entry_places (entry_id, user_id, place) values ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'x')$q$);
select pg_temp.expect_fail('傳道地點不能改 user_id', $q$update entry_places set user_id = '22222222-2222-2222-2222-222222222222'$q$);
select pg_temp.expect_fail('傳道地點不能搬到別筆紀錄', $q$update entry_places set entry_id = 'aaaaaaaa-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('準備：會被刪掉的規劃', $q$insert into ministry_entries (id, entry_date, duration_minutes, planned) values ('ffffffff-0000-0000-0000-000000000002', current_date + 22, 60, true)$q$);
select pg_temp.expect_ok('準備：它的地點', $q$insert into entry_places (entry_id, place) values ('ffffffff-0000-0000-0000-000000000002', '測試')$q$);
select pg_temp.expect_ok('刪掉規劃', $q$delete from ministry_entries where id = 'ffffffff-0000-0000-0000-000000000002'$q$);
select pg_temp.expect_rows('規劃刪掉，地點一起刪、其他不受影響', $q$select 1 from entry_places$q$, 1);
select pg_temp.expect_ok('標記興趣程度 4 顆星', $q$update contacts set interest = 4 where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('興趣程度超過 5 顆星被擋', $q$update contacts set interest = 6 where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('位置超出範圍被擋', $q$update contacts set lat = 120 where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('新增探訪紀錄', $q$insert into contact_visits (id, contact_id, visit_date, discussion) values ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', current_date, '談家庭')$q$);
select pg_temp.expect_ok('同一位可以有多次探訪', $q$insert into contact_visits (contact_id, visit_date) values ('cccccccc-0000-0000-0000-000000000001', current_date - 7)$q$);
select pg_temp.expect_ok('記錄不在家', $q$insert into contact_visits (contact_id, visit_date, not_home, follow_up_plan) values ('cccccccc-0000-0000-0000-000000000001', current_date, true, '有留單張')$q$);
select pg_temp.expect_rows('不在家也記在探訪紀錄裡', $q$select 1 from contact_visits where not_home$q$, 1);
select pg_temp.expect_ok('記下美好特質', $q$update contact_visits set qualities = '謙虛、愛家人' where id = 'dddddddd-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('美好特質超過 200 字被擋', $q$update contact_visits set qualities = repeat('好', 201) where id = 'dddddddd-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('探訪日期不能是未來', $q$insert into contact_visits (contact_id, visit_date) values ('cccccccc-0000-0000-0000-000000000001', current_date + 10)$q$);
select pg_temp.expect_fail('探訪紀錄不能改掛到別的對象', $q$update contact_visits set contact_id = gen_random_uuid() where id = 'dddddddd-0000-0000-0000-000000000001'$q$);

select pg_temp.expect_ok('續訪轉成聖經學生', $q$insert into bible_students (id, contact_id, start_date, study_material) values ('eeeeeeee-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', current_date, '教材')$q$);
select pg_temp.expect_rows('轉換後續訪資料與探訪紀錄都還在', $q$select 1 from contacts c join contact_visits v on v.contact_id = c.id where c.id = 'cccccccc-0000-0000-0000-000000000001'$q$, 3);
select pg_temp.expect_fail('同一位不能重複轉成學生', $q$insert into bible_students (contact_id, start_date) values ('cccccccc-0000-0000-0000-000000000001', current_date)$q$);
select pg_temp.expect_ok('新增課程紀錄', $q$insert into study_sessions (student_id, session_date, progress) values ('eeeeeeee-0000-0000-0000-000000000001', current_date, '第 1 課')$q$);
select pg_temp.expect_ok('學生可以有多筆課程', $q$insert into study_sessions (student_id, session_date, progress) values ('eeeeeeee-0000-0000-0000-000000000001', current_date - 7, '第 0 課')$q$);
select pg_temp.expect_fail('課程日期不能是未來', $q$insert into study_sessions (student_id, session_date) values ('eeeeeeee-0000-0000-0000-000000000001', current_date + 10)$q$);
select pg_temp.expect_fail('有學生資料時不能直接刪續訪對象', $q$delete from contacts where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_fail('學生資料不能改到別的聯絡人', $q$update bible_students set contact_id = gen_random_uuid()$q$);
select pg_temp.expect_ok('請假（加入跳過日期）', $q$update bible_students set skip_dates = array[current_date + 7] where id = 'eeeeeeee-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_ok('手動加排上課日', $q$update bible_students set extra_dates = array[current_date + 3] where id = 'eeeeeeee-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_rows('請假日期有存下來', $q$select 1 from bible_students where cardinality(skip_dates) = 1$q$, 1);
select pg_temp.expect_ok('月報告聖經學生可以留空（自動計算）', $q$insert into monthly_reports (month, bible_studies) values ('2026-09-01', null)$q$);

-- 其他帳號
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect_rows('別人讀不到我的紀錄', $q$select 1 from ministry_entries$q$, 0);
select pg_temp.expect_rows('別人讀不到我的每月目標', $q$select 1 from goal_changes$q$, 0);
update goal_changes set month_hours = 1; delete from goal_changes;
select pg_temp.expect_rows('別人讀不到我的目標', $q$select 1 from service_year_goals$q$, 0);
select pg_temp.expect_rows('別人讀不到我的月報告', $q$select 1 from monthly_reports$q$, 0);
select pg_temp.expect_rows('別人讀不到我的續訪', $q$select 1 from contacts$q$, 0);
select pg_temp.expect_rows('別人讀不到我的探訪紀錄', $q$select 1 from contact_visits$q$, 0);
select pg_temp.expect_fail('別人不能把探訪紀錄掛到我的續訪對象', $q$insert into contact_visits (contact_id, visit_date) values ('cccccccc-0000-0000-0000-000000000001', current_date)$q$);
select pg_temp.expect_rows('別人讀不到我的學生', $q$select 1 from bible_students$q$, 0);
select pg_temp.expect_rows('別人讀不到我的課程紀錄', $q$select 1 from study_sessions$q$, 0);
select pg_temp.expect_fail('別人不能把我的續訪轉成他的學生', $q$insert into bible_students (contact_id, start_date) values ('cccccccc-0000-0000-0000-000000000001', current_date)$q$);
select pg_temp.expect_fail('別人不能在我的學生底下新增課程', $q$insert into study_sessions (student_id, session_date) values ('eeeeeeee-0000-0000-0000-000000000001', current_date)$q$);
update bible_students set notes = 'hack', skip_dates = '{}', extra_dates = '{}'; delete from study_sessions; delete from bible_students;
update contacts set name = 'hack'; delete from contact_visits; delete from contacts;
delete from monthly_reports;
select pg_temp.expect_rows('別人讀不到我的傳道地點', $q$select 1 from entry_places$q$, 0);
select pg_temp.expect_fail('別人不能把地點掛到我的紀錄', $q$insert into entry_places (entry_id, place) values ('aaaaaaaa-0000-0000-0000-000000000001', 'hack')$q$);
update entry_places set place = 'hack', before_ids = '{}'; delete from entry_places;
select pg_temp.expect_rows('別人只看到自己的 profile', $q$select 1 from profiles where id = '11111111-1111-1111-1111-111111111111'$q$, 0);
update ministry_entries set duration_minutes = 1;
delete from ministry_entries; delete from service_year_goals;
update profiles set display_name = 'hack' where id = '11111111-1111-1111-1111-111111111111';
update profiles set last_backup_at = null where id = '11111111-1111-1111-1111-111111111111';

-- 未登入
reset request.jwt.claim.sub; set role anon;
select pg_temp.expect_rows('未登入讀不到紀錄', $q$select 1 from ministry_entries$q$, 0);
select pg_temp.expect_fail('未登入不能新增', $q$insert into ministry_entries (entry_date, duration_minutes) values (current_date, 60)$q$);
select pg_temp.expect_rows('未登入讀不到每月目標', $q$select 1 from goal_changes$q$, 0);
select pg_temp.expect_fail('未登入不能新增每月目標', $q$insert into goal_changes (from_month, month_hours) values ('2027-05-01', 50)$q$);
select pg_temp.expect_rows('未登入讀不到傳道地點', $q$select 1 from entry_places$q$, 0);
select pg_temp.expect_fail('未登入不能新增傳道地點', $q$insert into entry_places (entry_id, place) values ('aaaaaaaa-0000-0000-0000-000000000001', 'x')$q$);
select pg_temp.expect_rows('未登入讀不到 profiles', $q$select 1 from profiles$q$, 0);
select pg_temp.expect_fail('未登入不能刪帳號', $q$select public.delete_my_account()$q$);
set role authenticated;
select pg_temp.expect_fail('沒有登入身分時不能刪帳號', $q$select public.delete_my_account()$q$);

-- 檢查別人的操作沒有生效
reset role;
select pg_temp.expect_rows('別人改不到我的時間', $q$select 1 from ministry_entries where id = 'aaaaaaaa-0000-0000-0000-000000000001' and duration_minutes = 120$q$, 1);
select pg_temp.expect_rows('別人刪不到我的紀錄', $q$select 1 from ministry_entries where user_id = '11111111-1111-1111-1111-111111111111'$q$, 6);
select pg_temp.expect_rows('別人改不到也刪不到我的每月目標', $q$select 1 from goal_changes where month_hours in (70.5, 0)$q$, 2);
select pg_temp.expect_rows('別人刪不到我的目標', $q$select 1 from service_year_goals$q$, 1);
select pg_temp.expect_rows('別人刪不到我的月報告', $q$select 1 from monthly_reports$q$, 2);
select pg_temp.expect_rows('別人改不到我的備份時間', $q$select 1 from profiles where last_backup_at is not null$q$, 1);
select pg_temp.expect_rows('別人改不到也刪不到我的續訪', $q$select 1 from contacts where name = '王太太'$q$, 1);
select pg_temp.expect_rows('別人刪不到我的探訪紀錄', $q$select 1 from contact_visits$q$, 3);
select pg_temp.expect_rows('別人改不到刪不到我的學生', $q$select 1 from bible_students where notes is null and cardinality(skip_dates) = 1 and cardinality(extra_dates) = 1$q$, 1);
select pg_temp.expect_rows('別人刪不到我的課程紀錄', $q$select 1 from study_sessions$q$, 2);
select pg_temp.expect_rows('別人改不到也刪不到我的傳道地點', $q$select 1 from entry_places where place like '桃園市%' and cardinality(before_ids) = 1$q$, 1);
select pg_temp.expect_rows('別人改不到我的名字', $q$select 1 from profiles where display_name = '心萱'$q$, 1);
select pg_temp.expect_rows('RLS 全部開啟', $q$select 1 from pg_class where relname in ('profiles','ministry_entries','service_year_goals','monthly_reports','contacts','contact_visits','bible_students','study_sessions','entry_places','goal_changes') and relrowsecurity$q$, 10);
select pg_temp.expect_rows('anon 沒有任何資料表權限', $q$select 1 from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'$q$, 0);

-- 刪除續訪對象：探訪紀錄一起刪除
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_ok('新增第二位續訪', $q$insert into contacts (id, name) values ('cccccccc-0000-0000-0000-000000000002', '陳先生')$q$);
select pg_temp.expect_ok('第二位的探訪', $q$insert into contact_visits (contact_id, visit_date) values ('cccccccc-0000-0000-0000-000000000002', current_date)$q$);
select pg_temp.expect_ok('刪除第二位續訪', $q$delete from contacts where id = 'cccccccc-0000-0000-0000-000000000002'$q$);
select pg_temp.expect_rows('刪除後探訪紀錄一起刪掉、其他人的不受影響', $q$select 1 from contact_visits$q$, 3);
reset role;

-- 刪除學生資料：課程一起刪，續訪保留
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_ok('刪除學生資料', $q$delete from bible_students where id = 'eeeeeeee-0000-0000-0000-000000000001'$q$);
select pg_temp.expect_rows('刪除學生後課程紀錄一起刪除', $q$select 1 from study_sessions$q$, 0);
select pg_temp.expect_rows('刪除學生後續訪資料保留', $q$select 1 from contacts where id = 'cccccccc-0000-0000-0000-000000000001'$q$, 1);
select pg_temp.expect_ok('刪除學生後就能刪除續訪', $q$delete from contacts where id = 'cccccccc-0000-0000-0000-000000000001'$q$);
reset role;

-- 刪除帳號：資料一起刪除（先放一位還有學生資料的續訪，確認也能刪乾淨）
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_ok('準備：續訪', $q$insert into contacts (id, name) values ('cccccccc-0000-0000-0000-000000000003', '刪帳號測試')$q$);
select pg_temp.expect_ok('準備：學生', $q$insert into bible_students (id, contact_id, start_date) values ('eeeeeeee-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000003', current_date)$q$);
select pg_temp.expect_ok('準備：課程', $q$insert into study_sessions (student_id, session_date) values ('eeeeeeee-0000-0000-0000-000000000003', current_date)$q$);
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_ok('本人刪除帳號', $q$select public.delete_my_account()$q$);
reset role;
select pg_temp.expect_rows('刪帳號後不留任何紀錄', $q$select 1 from ministry_entries union all select 1 from service_year_goals union all select 1 from monthly_reports union all select 1 from contacts union all select 1 from contact_visits union all select 1 from bible_students union all select 1 from study_sessions union all select 1 from entry_places union all select 1 from goal_changes union all select 1 from profiles where id = '11111111-1111-1111-1111-111111111111'$q$, 0);
select pg_temp.expect_rows('另一個帳號不受影響', $q$select 1 from auth.users where id = '22222222-2222-2222-2222-222222222222'$q$, 1);

select (case when ok then 'PASS ' else 'FAIL ' end) || name from results;
select count(*) filter (where ok) || '/' || count(*) || ' PASS' from results;
