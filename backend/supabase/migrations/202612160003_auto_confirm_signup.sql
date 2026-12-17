begin;

create or replace function public.waqt_auto_confirm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists waqt_auto_confirm_signup on auth.users;
create trigger waqt_auto_confirm_signup
before insert on auth.users
for each row execute function public.waqt_auto_confirm();

update auth.users
set email_confirmed_at = now()
where email_confirmed_at is null;

commit;
