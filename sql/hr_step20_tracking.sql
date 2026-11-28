-- =====================================================================
-- RCL ERP – HR module. Step 20 (20-11-2026): LOCATION TRACKING of the employees while they are on duty.
-- Asked 20-11-2026: "saglet main location tracking pratek employee ch karaych aahe ek tab banaw … bydefault saglenche on asel off pn
-- krta yeil date wise pn ase location data 1 month sathi asel 1 month nantr auto delet hoil backup gheta yenaar nahi"; his answer:
-- "duety in zzal ki out prynt track aasel tya nantr nahi" – ONLY from his IN to his OUT.
-- WHERE: Supabase → project rcl-hr → SQL Editor → paste the whole file → Run. ONLY in rcl-hr. After step 19. Safe to run twice.
-- WHAT:  TWO NEW tables and ONE daily timer. Nothing existing is changed.
--   hr_track_points – where a person was, sent by his phone every 5 minutes between his IN and his OUT (never outside them – the
--                     HR server refuses such a point). Kept 30 DAYS: the timer below deletes older points every night. These points are
--                     NOT in the HR backup / export (api/backup-export.js does not list them).
--   hr_track_off    – tracking switched OFF for a person: from a day, to a day (empty "to" = until it is switched on again), with the
--                     reason, who and when; switched on again = the row is ended (ended_by / ended_at) – never deleted.
--   the timer       – "hr-track-30-days", every night at 02:30 India time: delete from hr_track_points where at < now() - 30 days.
--                     This is the ONLY delete, and it is the one he asked for. (Supabase's own daily database backups of the platform
--                     keep their copy for their own few days – that is Supabase's, not this step's.)
-- Every table is for the HR server only: row level security on, nothing for anon / authenticated.
-- Stop the timer: select cron.unschedule('hr-track-30-days');
-- Rollback (only while nothing is kept): select cron.unschedule('hr-track-30-days'); drop table public.hr_track_points; drop table public.hr_track_off;
-- =====================================================================
do $$ begin
  if to_regclass('public.hr_punches') is null then raise exception 'Run the HR steps before this one (sql/hr_step4_attendance.sql …).'; end if;
end $$;

create table if not exists public.hr_track_points (
  id bigserial primary key,
  site text not null, employee_id uuid not null references public.hr_employees (id),
  at timestamptz not null,                      -- when the phone took it
  lat double precision not null check (lat between -90 and 90), lng double precision not null check (lng between -180 and 180),
  acc real, speed real, mock boolean not null default false,
  seq bigint not null,                          -- the phone's own number of the point (its second): sent twice, kept once
  received_at timestamptz not null default now()
);
create unique index if not exists hr_track_points_once on public.hr_track_points (employee_id, seq);
create index if not exists hr_track_points_day on public.hr_track_points (site, at);
create index if not exists hr_track_points_person on public.hr_track_points (employee_id, at);

create table if not exists public.hr_track_off (
  id bigserial primary key,
  site text not null, employee_id uuid not null references public.hr_employees (id),
  from_day date not null, to_day date,          -- empty to_day: off until switched on again
  reason text not null default '',
  set_by text not null, set_at timestamptz not null default now(),
  ended_by text not null default '', ended_at timestamptz,
  check (to_day is null or to_day >= from_day)
);
create index if not exists hr_track_off_person on public.hr_track_off (employee_id) where ended_at is null;

do $$ declare t text; begin
  foreach t in array array['hr_track_points', 'hr_track_off'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('revoke all on sequence public.%I from public, anon, authenticated', t || '_id_seq');
    execute format('grant usage, select on sequence public.%I to service_role', t || '_id_seq');
  end loop;
end $$;
grant select, insert, delete on public.hr_track_points to service_role;      -- (delete: the 30-day timer only; the server never deletes)
grant select, insert, update on public.hr_track_off to service_role;

-- the 30 days: every night at 02:30 India time (21:00 UTC)
create extension if not exists pg_cron;
select cron.schedule('hr-track-30-days', '0 21 * * *', $job$ delete from public.hr_track_points where at < now() - interval '30 days' $job$);

notify pgrst, 'reload schema';
select 'HR step 20 done · new tables ' || (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('hr_track_points', 'hr_track_off'))
  || ' of 2 · timer ' || (select count(*) from cron.job where jobname = 'hr-track-30-days') || ' of 1' as result;
