begin;

-- 1. Append-only audit history for time entry corrections, approvals, and force-closures.
create table if not exists public.time_entry_audits (
  id uuid primary key default gen_random_uuid(),
  time_entry_id uuid not null references public.time_entries(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  action text not null check (action in ('corrected', 'approved', 'force_closed')),
  old_clock_in timestamptz not null,
  old_clock_out timestamptz,
  new_clock_in timestamptz not null,
  new_clock_out timestamptz,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists time_entry_audits_entry_idx
  on public.time_entry_audits (time_entry_id, created_at desc);

create or replace function public.waqt_audit_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'time_entry_audits is append-only' using errcode = '42501';
end;
$$;

drop trigger if exists time_entry_audits_immutable on public.time_entry_audits;
create trigger time_entry_audits_immutable
  before update or delete on public.time_entry_audits
  for each row execute function public.waqt_audit_guard();

alter table public.time_entry_audits enable row level security;
revoke all on public.time_entry_audits from anon, authenticated;
grant select on public.time_entry_audits to authenticated, waqt_api;
grant insert on public.time_entry_audits to waqt_api;

drop policy if exists read_entry_audit on public.time_entry_audits;
create policy read_entry_audit on public.time_entry_audits
  for select to authenticated, waqt_api
  using (
    public.waqt_is_admin()
    or exists (
      select 1 from public.time_entries e
      where e.id = time_entry_audits.time_entry_id and e.user_id = auth.uid()
    )
  );

drop policy if exists write_entry_audit on public.time_entry_audits;
create policy write_entry_audit on public.time_entry_audits
  for insert to waqt_api
  with check (public.waqt_is_admin() and actor_id = auth.uid());

-- 2. Allow managers/admins to close forgotten breaks on another user's entry during force-close.
drop policy if exists write_break on public.breaks;
create policy write_break on public.breaks
  for all to waqt_api
  using (
    exists (
      select 1 from public.time_entries e
      where e.id = breaks.time_entry_id
        and (
          e.user_id = auth.uid()
          or (public.waqt_is_admin() and e.user_id <> auth.uid())
        )
    )
  )
  with check (
    exists (
      select 1 from public.time_entries e
      where e.id = breaks.time_entry_id
        and (
          e.user_id = auth.uid()
          or (public.waqt_is_admin() and e.user_id <> auth.uid())
        )
    )
  );

-- 3. Prevent self-correction at the schema level.
alter table public.time_entries drop constraint if exists no_self_correction;
alter table public.time_entries add constraint no_self_correction
  check (corrected_by is null or corrected_by <> user_id);

-- 4. Remove automatic email confirmation trigger so self-signup requires verification.
drop trigger if exists waqt_auto_confirm_signup on auth.users;
drop function if exists public.waqt_auto_confirm();

commit;
