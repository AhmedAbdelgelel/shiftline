begin;
create extension if not exists btree_gist;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='waqt_api') then
    create role waqt_api nologin;
  end if;
end $$;
grant waqt_api to postgres;
grant usage on schema public, auth to waqt_api;
grant execute on function auth.uid(), auth.jwt() to waqt_api;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 120),
 role text not null default 'employee' check(role in ('employee','admin','manager')),
 weekly_target_hours integer not null default 40 check(weekly_target_hours between 1 and 168),
 avatar_path text
);
create table public.shifts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles,
 planned_start timestamptz not null, planned_end timestamptz not null,
 location text not null check(length(trim(location)) between 1 and 120),
 cancelled boolean not null default false,
 check(planned_end>planned_start),
 exclude using gist (user_id with =, tstzrange(planned_start,planned_end) with &&) where (not cancelled)
);
create table public.time_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles,
 shift_id uuid references public.shifts,
 clock_in timestamptz not null, clock_out timestamptz,
 status text not null default 'pending' check(status in ('pending','corrected','approved')),
 corrected_by uuid references public.profiles, correction_note text,
 check(clock_out is null or clock_out>clock_in),
 check(clock_out is not null or status='pending'),
 check(correction_note is null or length(trim(correction_note)) between 1 and 500)
);
create unique index single_open_entry on public.time_entries(user_id) where clock_out is null;
create index entries_employee_clock on public.time_entries(user_id,clock_in desc);
create table public.breaks (
 id uuid primary key default gen_random_uuid(),
 time_entry_id uuid not null references public.time_entries on delete cascade,
 start_at timestamptz not null, end_at timestamptz,
 check(end_at is null or end_at>=start_at),
 exclude using gist (time_entry_id with =, tstzrange(start_at,end_at) with &&)
);
create unique index single_open_break on public.breaks(time_entry_id) where end_at is null;
create table public.break_rules (
 id integer primary key check(id=1),
 min_work_minutes integer not null check(min_work_minutes>0),
 required_break_minutes integer not null check(required_break_minutes>0)
);
insert into public.break_rules values (1,360,30);
create function public.waqt_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,name,role) values(new.id,
 coalesce(nullif(left(trim(new.raw_user_meta_data->>'name'),120),''),'Employee'),
 case when new.raw_app_meta_data->>'role' in ('employee','admin','manager') then new.raw_app_meta_data->>'role' else 'employee' end);
 return new;
end
$$;
create trigger waqt_signup after insert on auth.users for each row execute function public.waqt_profile();
create function public.waqt_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','manager') and
     p.role=auth.jwt()->'app_metadata'->>'role');
$$;
alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.time_entries enable row level security;
alter table public.breaks enable row level security;
alter table public.break_rules enable row level security;
revoke all on public.profiles,public.shifts,public.time_entries,public.breaks,public.break_rules from anon,authenticated;
grant select on public.profiles,public.shifts,public.time_entries,public.breaks,public.break_rules to authenticated,waqt_api;
grant insert, update on public.shifts,public.time_entries,public.breaks to waqt_api;
create policy read_profile on public.profiles for select to authenticated,waqt_api using (id=auth.uid() or public.waqt_is_admin());
create policy read_shift on public.shifts for select to authenticated,waqt_api using (user_id=auth.uid() or public.waqt_is_admin());
create policy write_shift on public.shifts for all to waqt_api using (public.waqt_is_admin()) with check (public.waqt_is_admin());
create policy read_entry on public.time_entries for select to authenticated,waqt_api using (user_id=auth.uid() or public.waqt_is_admin());
create policy write_entry on public.time_entries for all to waqt_api using (user_id=auth.uid() or public.waqt_is_admin()) with check (user_id=auth.uid() or public.waqt_is_admin());
create policy read_break on public.breaks for select to authenticated,waqt_api using (exists(select 1 from public.time_entries e where e.id=breaks.time_entry_id));
create policy write_break on public.breaks for all to waqt_api using (exists(select 1 from public.time_entries e where e.id=breaks.time_entry_id and e.user_id=auth.uid()))
 with check (exists(select 1 from public.time_entries e where e.id=breaks.time_entry_id and e.user_id=auth.uid()));
create policy read_rule on public.break_rules for select to authenticated,waqt_api using (auth.uid() is not null);
insert into storage.buckets(id,name,public) values ('avatars','avatars',false),('reports','reports',false) on conflict (id) do nothing;
create policy waqt_avatar_read on storage.objects for select to authenticated
 using (bucket_id='avatars' and ((storage.foldername(name))[1]=auth.uid()::text or public.waqt_is_admin()));
create policy waqt_report_write on storage.objects for insert to authenticated
 with check (bucket_id='reports' and public.waqt_is_admin() and (storage.foldername(name))[1]=auth.uid()::text);
create policy waqt_report_read on storage.objects for select to authenticated
 using (bucket_id='reports' and public.waqt_is_admin() and (storage.foldername(name))[1]=auth.uid()::text);
commit;
