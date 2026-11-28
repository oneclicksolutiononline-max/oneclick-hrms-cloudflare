-- =====================================================================
-- RCL ERP – HR module. ONE TIME, part 2 of 2 (23-11-2026): REMOVE the people of today's wrong-site import (18B's people put in at VTR).
-- Asked 23-11-2026: "chukun VTR madhun 18B che lok HR madhe import zalet … ata tyana remove kraych … VTR data live aahe … SQL run krel
-- aaj jyana mi import kel lagech te nighun jatil".
--
-- !!  THIS DELETES THOSE PEOPLE FOR EVER. It cannot be taken back from here.  !!
-- BEFORE: 1. run part 1 (hr_once_wrong_site_import_1_look.sql) and read its list;
--         2. make a backup: Supabase → project rcl-hr → Database → Backups.
-- WHERE: Supabase → project rcl-hr → SQL Editor → paste the whole file → Run. ONLY in rcl-hr – never another project.
--
-- REMOVED – ONLY the employees an Excel import put in on 23-11-2026 (India time) at the VTR site (code S1), and only who has NOT been
--   used yet: he, his history, what the import gave him (personal details / KYC, profile, family rows, PF / ESIC ticks, salary, a
--   waiting bank change) and the lists he was put in (work places, shifts, policies, leave credits, reporting, "not applicable").
-- KEPT – the VTR people of before, every other site (18B too), and an imported person who has been used already (attendance, phone,
--   face, leave, papers, pay, tracking, requests, people reporting to him): part 1 lists him with why – he is removed by hand.
-- NOT TOUCHED: the Portal (their "My HR" sign-ins stay there), the files in Storage, departments / designations the import made, the
--   audit (what was done stays written). FALCON drops them by itself at its next hourly copy of HR.
-- It runs in ONE transaction: all of it or nothing. It stops by itself, removing nothing, if the database has a table this file does
--   not know.
-- =====================================================================
begin;

do $$
declare known text[] := array['hr_employees', 'hr_employment', 'hr_employee_private', 'hr_employee_profile', 'hr_employee_rows', 'hr_pay_emp', 'hr_salaries',
  'hr_bank_changes', 'hr_place_people', 'hr_shift_people', 'hr_policy_assign', 'hr_leave_credits', 'hr_doc_na', 'hr_reporting', 'hr_notify_queue',
  'hr_punches', 'hr_day_entries', 'hr_regularize', 'hr_month_people', 'hr_devices', 'hr_device_tries', 'hr_faces', 'hr_face_tries', 'hr_face_consents',
  'hr_selfie_holds', 'hr_leave_requests', 'hr_leave_adjust', 'hr_leave_files', 'hr_employee_docs', 'hr_doc_events', 'hr_doc_overrides', 'hr_payslips',
  'hr_advances', 'hr_pay_adjust', 'hr_fnf', 'hr_track_points', 'hr_track_off', 'hr_cpolicy_accepts', 'hr_asks', 'hr_transfers', 'hr_flows',
  'hr_approvers', 'hr_insurance', 'hr_invites', 'hr_email_checks'];
  -- the tables whose rows are NEVER removed here (a person with a row in one is kept); what hangs on them is not looked at
  never text[] := array['hr_notify_queue', 'hr_punches', 'hr_day_entries', 'hr_regularize', 'hr_month_people', 'hr_devices', 'hr_device_tries', 'hr_faces',
  'hr_face_tries', 'hr_face_consents', 'hr_selfie_holds', 'hr_leave_requests', 'hr_leave_adjust', 'hr_leave_files', 'hr_employee_docs', 'hr_doc_events',
  'hr_doc_overrides', 'hr_payslips', 'hr_advances', 'hr_pay_adjust', 'hr_fnf', 'hr_track_points', 'hr_track_off', 'hr_cpolicy_accepts', 'hr_asks',
  'hr_transfers', 'hr_flows', 'hr_approvers', 'hr_insurance', 'hr_invites', 'hr_email_checks'];
  other text;
begin
  with recursive r(t) as (
    select 'public.hr_employees'::regclass
    union select c.conrelid::regclass from pg_constraint c join r on c.confrelid = r.t
          where c.contype = 'f' and replace(r.t::text, 'public.', '') <> all (never))
  select string_agg(t::text, ', ') into other from r where replace(t::text, 'public.', '') <> all (known);
  if other is not null then raise exception 'Stopped, nothing was removed: the database has a table this file does not know (%). Ask for the file to be brought up to date.', other; end if;
end $$;
-- ── who: the employees put in by an Excel import on 23-11-2026 (India time) at the VTR site (code S1) ──────────────────────
drop table if exists pg_temp.w_the, pg_temp.w_imp, pg_temp.w_busy;
create temp table w_the as select 'S1'::text as site, date '2026-11-23' as day;
create temp table w_imp as
select e.id, e.code, e.name, e.site, e.status, e.created_at, e.created_by
from public.hr_employees e, w_the t
where e.site = t.site and (e.created_at at time zone 'Asia/Kolkata')::date = t.day
  and exists (select 1 from public.hr_employment m where m.employee_id = e.id and m.note = 'Joined (import)');

-- ── what keeps a person: anything that only USE makes (attendance, phone, face, leave, papers, pay, tracking, requests …), or
--    somebody who is NOT of this import reporting to him. Such a person is KEPT (removed by hand, or asked again). ─────────────
create temp table w_busy (id uuid, why text);
do $$
declare t text; k text[] := array[
  'hr_punches:attendance', 'hr_day_entries:attendance', 'hr_regularize:attendance', 'hr_month_people:attendance (month)',
  'hr_devices:a phone', 'hr_device_tries:a phone', 'hr_faces:a face', 'hr_face_tries:a face', 'hr_face_consents:a face', 'hr_selfie_holds:a selfie',
  'hr_leave_requests:leave', 'hr_leave_adjust:leave', 'hr_leave_files:leave', 'hr_employee_docs:papers', 'hr_doc_events:papers', 'hr_doc_overrides:papers',
  'hr_payslips:pay', 'hr_advances:pay', 'hr_pay_adjust:pay', 'hr_fnf:pay', 'hr_track_points:tracking', 'hr_track_off:tracking',
  'hr_cpolicy_accepts:policies accepted', 'hr_asks:requests', 'hr_transfers:a transfer', 'hr_flows:approvals', 'hr_approvers:he approves',
  'hr_insurance:insurance', 'hr_invites:an onboarding link', 'hr_email_checks:an e-mail check'];
begin
  foreach t in array k loop
    if to_regclass('public.' || split_part(t, ':', 1)) is not null then
      execute format('insert into w_busy select distinct x.employee_id, %L from public.%I x where x.employee_id in (select id from w_imp)', split_part(t, ':', 2), split_part(t, ':', 1));
    end if;
  end loop;
end $$;
insert into w_busy select distinct e.reports_to, 'people report to him' from public.hr_employees e where e.reports_to in (select id from w_imp) and e.id not in (select id from w_imp);
insert into w_busy select distinct m.reports_to, 'people report to him' from public.hr_employment m where m.reports_to in (select id from w_imp) and m.employee_id not in (select id from w_imp);
do $$ begin
  if to_regclass('public.hr_reporting') is not null then
    insert into w_busy select distinct r.manager_id, 'people report to him' from public.hr_reporting r where r.manager_id in (select id from w_imp) and r.employee_id not in (select id from w_imp);
  end if;
end $$;

-- ── who goes: imported today at S1 and not used ──
drop table if exists pg_temp.w_gone;
create temp table w_gone as select id, code, name from w_imp where id not in (select id from w_busy where id is not null);

-- the log of HR's messages stays – only no longer tied to a record that goes (as "Delete" on his page does)
do $$ begin
  if to_regclass('public.hr_notify_queue') is not null then update public.hr_notify_queue set employee_id = null where employee_id in (select id from w_gone); end if;
end $$;
-- what the import gave him, and the lists he was put in
do $$
declare t text;
begin
  foreach t in array array['hr_employee_private', 'hr_employee_profile', 'hr_employee_rows', 'hr_pay_emp', 'hr_salaries', 'hr_bank_changes',
    'hr_place_people', 'hr_shift_people', 'hr_policy_assign', 'hr_leave_credits', 'hr_doc_na'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where employee_id in (select id from w_gone)', t); end if;
  end loop;
  if to_regclass('public.hr_reporting') is not null then
    delete from public.hr_reporting where employee_id in (select id from w_gone) or manager_id in (select id from w_gone);
  end if;
end $$;
delete from public.hr_employment where employee_id in (select id from w_gone);
update public.hr_employees set reports_to = null where id in (select id from w_gone) and reports_to is not null;
delete from public.hr_employees where id in (select id from w_gone) and site = (select site from w_the);

insert into public.hr_audit (site, email, action, target, detail)
select (select site from w_the), 'sql', 'Employees removed – wrong-site import', (select count(*) from w_gone) || ' employees',
  jsonb_build_object('file', 'hr_once_wrong_site_import_2_remove.sql', 'asked', '23-11-2026', 'imported_on', (select day from w_the),
                     'removed', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code), '[]'::jsonb) from w_gone),
                     'kept', (select coalesce(jsonb_agg(distinct i.code), '[]'::jsonb) from w_imp i where i.id in (select id from w_busy)));

commit;

-- what is there after (shown as the answer): "left of the import" must be the KEPT ones of part 1 only
select (select count(*) from w_gone) as "removed",
       (select count(*) from public.hr_employees e where e.id in (select id from w_imp)) as "left of the import (kept)",
       (select count(*) from public.hr_employees e where e.site = (select site from w_the)) as "VTR (S1) employees now";
