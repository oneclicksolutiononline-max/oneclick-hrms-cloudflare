-- =====================================================================
-- RCL ERP – HR module. ONE TIME, part 1 of 2 (23-11-2026): LOOK at the people of today's wrong-site import. THIS FILE CHANGES NOTHING.
-- Asked 23-11-2026: "chukun VTR madhun 18B che lok HR madhe import zalet … ata tyana remove kraych … VTR data live aahe … SQL run krel
-- aaj jyana mi import kel lagech te nighun jatil".
-- WHO: the employees an Excel import put in on 23-11-2026 (India time) at the VTR site (code S1). Nobody else – the VTR people of
--   before, the 18B site and every other site are not looked at.
-- WHERE: Supabase → project rcl-hr → SQL Editor → paste the whole file → Run. It only reads (two scratch lists live only while it runs).
-- READ the result: every line "REMOVED" goes in part 2; "KEPT" stays (he has been used already – why is written).
-- STOP and say so if: a REAL VTR person is in the list; or the line "CHANGED by the import" names anybody (an import also CHANGES a
--   VTR employee whose code was in the file – part 2 does not put those back); or the count is 0 (then VTR's code is not S1).
-- =====================================================================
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

-- ── the answer: ONE list ─────────────────────────────────────────────────────────────────────────────────────────────────
select x."line", x."code", x."name", x."will be"
from (
  select 1 as o, '' as k, 'Import ' || to_char(a.at at time zone 'Asia/Kolkata', 'DD-MM-YYYY HH24:MI') || ' by ' || a.email || ': ' || a.target as "line",
         '' as "code", '' as "name",
         case when coalesce(a.detail -> 'changed', '{}'::jsonb) = '{}'::jsonb then '' else 'CHANGED by the import (not put back): ' || (select string_agg(c, ', ') from jsonb_object_keys(a.detail -> 'changed') c) end as "will be"
  from public.hr_audit a, w_the t
  where a.site = t.site and a.action in ('Employees imported', 'Employee sheet imported') and (a.at at time zone 'Asia/Kolkata')::date = t.day
  union all
  select 2, '', 'TOTAL imported on 23-11-2026 at S1: ' || (select count(*) from w_imp) || ' · removed by part 2: ' ||
         (select count(*) from w_imp where id not in (select id from w_busy where id is not null)) || ' · kept: ' ||
         (select count(distinct id) from w_busy where id is not null), '', '', ''
  union all
  select 3, i.code, 'Employee', i.code, i.name,
         case when b.why is null then 'REMOVED' else 'KEPT – ' || b.why end
  from w_imp i left join (select id, string_agg(distinct why, ', ') why from w_busy group by id) b on b.id = i.id
) x
order by x.o, x.k;
