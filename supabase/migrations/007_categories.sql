-- ============================================================
-- 傳道手帳：類別改成 傳道／其他服務（折抵）／休假
-- 伯特利服務併入其他服務；新增休假（不算進傳道，也不算進折抵）
-- 可以重複執行。請在 001～006 之後執行。
-- ============================================================

-- 1. 先拿掉舊的類別限制（名稱是建表時自動產生的）
alter table public.ministry_entries drop constraint if exists ministry_entries_category_check;

-- 2. 舊的伯特利服務改成其他服務（時數不變）
update public.ministry_entries set category = 'other' where category = 'bethel';

-- 3. 新的類別限制
alter table public.ministry_entries add constraint ministry_entries_category_check
  check (category in ('ministry', 'other', 'leave'));
