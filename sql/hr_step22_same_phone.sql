-- =====================================================================
-- RCL ERP – HR module. Step 22 (27-11-2026): ONE PHONE – WHICHEVER APP. The Play Store's app and the app given by its file (APK) on the
-- SAME phone are the same phone for attendance.
-- Asked 27-11-2026: "Aik n ata je user la error aahe in out nahi dakhwat device tr same aahe n app play store aso ki apk" → "Kr he fix".
-- Why: the app names the phone by Android's ANDROID_ID, which follows the app's SIGNING KEY – the Play Store's app (Google's key) and
-- the APK (ours) get two different numbers on one phone, so HR took the second one for "another phone" (no IN / OUT). The app now
-- also sends the phone's DRM number (Widevine's device id – the SAME for every app of the phone), only as a SHA-256; the server keeps
-- only a SHA-256 of that again.
-- WHERE: Supabase → project rcl-hr → SQL Editor → paste the whole file → Run. ONLY in rcl-hr. After step 14. Safe to run twice.
-- WHAT:  TWO NEW, EMPTY columns of the phones' table – nothing existing is changed; no row is touched:
--   hr_devices.hw_hash    – the phone's DRM number (as the server's SHA-256), written at the next punch of the phone tied today
--   hr_devices.key2_hash  – the phone key of the OTHER app of the same phone (each app keeps its own key), written at its first punch
-- Until it is run: a phone is known only by its app's number, exactly as before.
-- Rollback: alter table public.hr_devices drop column hw_hash, drop column key2_hash;
-- =====================================================================
do $$ begin
  if to_regclass('public.hr_devices') is null then raise exception 'Run the HR steps before this one (sql/hr_step4_attendance.sql …).'; end if;
end $$;

alter table public.hr_devices add column if not exists hw_hash text;
alter table public.hr_devices add column if not exists key2_hash text;
create index if not exists hr_devices_hw on public.hr_devices (hw_hash) where active and hw_hash is not null;

notify pgrst, 'reload schema';
select 'HR step 22 done · phone columns ' || (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'hr_devices'
  and column_name in ('hw_hash', 'key2_hash')) || ' of 2' as result;
