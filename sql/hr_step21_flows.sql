-- =====================================================================
-- RCL ERP – HR module. Step 21 (21-11-2026): WHO VERIFIES / APPROVES – PERSON BY PERSON, STEP BY STEP · a punch from OUTSIDE a work
-- place with its reason and proof · a NEW EMPLOYEE sent for verification · a TRANSFER the new site accepts.
-- Asked 21-11-2026: "verification and approval te pn multiple asu shaktat he role wise nahi user wise apan set krta yaw" – his answer:
-- "koni ekane nahi step by step asel"; "employee out side location madhun sign out kru shakel but tyala genuine reason deyla lagel
-- bolun pn text yetil auto voice pn save hoil … photo camera madhunch … konakade verification ani kona kade approval ek or multiple"
-- ("sign in and out 2 ni"; not approved = the punch does not count, he regularizes); "add employee … draft save krta yeil … sent to
-- verification … approve kel ki lagech employee code"; "transfer … jya site kade zalel site warti accept hot nahi to prynt sign in
-- out everywhere … tikdle hr ni accept kel ki … ho hr la alerts".
-- WHERE: Supabase → project rcl-hr → SQL Editor → paste the whole file → Run. ONLY in rcl-hr. After step 20. Safe to run twice.
-- WHAT:  THREE NEW tables and ONE NEW private bucket. Nothing existing is changed; no row of before is touched.
--   hr_approvers  – for ONE person (or, with no person, for the SITE: a new employee and everybody who has no row of his own): who
--                   VERIFIES and who APPROVES, each a named user (his e-mail = his user ID), in the ORDER they decide (pos). A row is
--                   ended (ended_by / ended_at), never deleted.
--   hr_flows      – one thing that goes through those steps: a punch from outside ('outside_punch') or a new employee ('new_employee',
--                   also his DRAFT). It keeps the people of its steps as they were when it was sent (chain), where it stands (step),
--                   and who decided what and when (steps). Nothing is deleted: cancelled / rejected stay.
--   hr_transfers  – an employee sent to another site (some days / permanent): from when, why, by whom; then what the NEW site's HR
--                   set when accepting (from which day, where he may punch, whom he reports to) or the reason of the reject.
--   the PRIVATE bucket "hr-proofs" (3 MB a file): the proof photos (JPG, taken by the camera) and the voice of a reason.
-- Every table is for the HR server only: row level security on, nothing for anon / authenticated. The server never deletes a row.
-- Rollback (only while nothing is kept): drop table public.hr_transfers, public.hr_flows, public.hr_approvers;
--   delete from storage.buckets where id = 'hr-proofs';
-- =====================================================================
do $$ begin
  if to_regclass('public.hr_punches') is null or to_regclass('public.hr_reporting') is null then
    raise exception 'Run the HR steps before this one (sql/hr_step4_attendance.sql … sql/hr_step15_employee.sql).';
  end if;
end $$;

create table if not exists public.hr_approvers (
  id bigserial primary key,
  site text not null,
  employee_id uuid references public.hr_employees (id),          -- empty: the site's own steps (a new employee; a person with none of his own)
  stage text not null check (stage in ('verify', 'approve')),
  pos integer not null default 1 check (pos between 1 and 20),    -- the order inside the stage: 1 decides first
  email text not null check (email = lower(email) and email <> ''),   -- the user who decides (his user ID)
  name text not null default '',
  set_by text not null, set_at timestamptz not null default now(),
  ended_by text not null default '', ended_at timestamptz
);
create unique index if not exists hr_approvers_once on public.hr_approvers (site, coalesce(employee_id, '00000000-0000-0000-0000-000000000000'::uuid), stage, email) where ended_at is null;
create index if not exists hr_approvers_person on public.hr_approvers (employee_id) where ended_at is null;
create index if not exists hr_approvers_who on public.hr_approvers (email) where ended_at is null;

create table if not exists public.hr_flows (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  kind text not null check (kind in ('outside_punch', 'new_employee')),
  employee_id uuid references public.hr_employees (id),          -- a new employee: empty until he is approved
  punch_id uuid references public.hr_punches (id),               -- outside_punch: the punch that waits
  day date,
  body jsonb not null default '{}',                               -- outside_punch: reason, voice, photos, nearest place, metres · new_employee: the form, the papers
  status text not null default 'pending' check (status in ('draft', 'pending', 'approved', 'rejected', 'cancelled')),
  chain jsonb not null default '[]',                              -- the people of its steps, in order, as they were when it was sent
  step integer not null default 0,                                -- which of them it waits for (0 = the first)
  steps jsonb not null default '[]',                              -- who decided what, when, with which note
  asked_by text not null, asked_at timestamptz not null default now(),
  sent_at timestamptz, decided_at timestamptz, updated_at timestamptz not null default now()
);
create unique index if not exists hr_flows_punch on public.hr_flows (punch_id) where punch_id is not null;
create index if not exists hr_flows_open on public.hr_flows (site, kind, status);
create index if not exists hr_flows_person on public.hr_flows (employee_id, day);
create index if not exists hr_flows_by on public.hr_flows (asked_by, kind);

create table if not exists public.hr_transfers (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id),
  from_site text not null, to_site text not null,
  mode text not null check (mode in ('days', 'permanent')),
  leaves_at timestamptz not null,                                 -- when he leaves the old site
  from_day date not null, to_day date,                            -- 'days': the last day at the new site
  reason text not null default '',
  status text not null default 'sent' check (status in ('sent', 'accepted', 'rejected', 'cancelled', 'returned')),
  sent_by text not null, sent_at timestamptz not null default now(),
  start_day date,                                                 -- accepted: at the new site from this day
  places_mode text not null default 'all' check (places_mode in ('all', 'selected')),
  place_ids jsonb not null default '[]',                          -- 'selected': his work places at the new site
  reporting jsonb not null default '[]',                          -- whom he reports to at the new site
  decided_by text not null default '', decided_at timestamptz, reject_reason text not null default '',
  back jsonb not null default '{}',                               -- 'days': what he goes back to (department, designation, reporting of before)
  returned_at timestamptz,
  check (from_site <> to_site), check (to_day is null or to_day >= from_day), check (mode = 'permanent' or to_day is not null)
);
create unique index if not exists hr_transfers_one_open on public.hr_transfers (employee_id) where status = 'sent';
create index if not exists hr_transfers_to on public.hr_transfers (to_site, status);
create index if not exists hr_transfers_from on public.hr_transfers (from_site, status);

do $$ declare t text; begin
  foreach t in array array['hr_approvers', 'hr_flows', 'hr_transfers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to service_role', t);      -- no delete: nothing is ever deleted
  end loop;
end $$;
revoke all on sequence public.hr_approvers_id_seq from public, anon, authenticated;
grant usage, select on sequence public.hr_approvers_id_seq to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('hr-proofs', 'hr-proofs', false, 3145728, array['image/jpeg', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg'])
  on conflict (id) do nothing;

notify pgrst, 'reload schema';
select 'HR step 21 done · tables ' || (select count(*) from information_schema.tables where table_schema = 'public'
  and table_name in ('hr_approvers', 'hr_flows', 'hr_transfers')) || ' of 3 · private bucket hr-proofs '
  || (select count(*) from storage.buckets where id = 'hr-proofs' and public = false) as done;
