-- 007: (1) members sign up / log in with their MOBILE NUMBER (the app builds a hidden email from it), so no confirmation email is needed;
--      (2) payment reminders from the Cashier (one member, or everyone). Run AFTER 001-006, in the same Supabase project.

-- 1) accounts are confirmed automatically (the Admin/Cashier approval is still required before anyone sees data)
create or replace function auto_confirm_new_user() returns trigger language plpgsql security definer set search_path = public, auth as $$
begin if new.email_confirmed_at is null then new.email_confirmed_at := now(); end if; return new; end $$;
drop trigger if exists auto_confirm_new_user on auth.users;
create trigger auto_confirm_new_user before insert on auth.users for each row execute function auto_confirm_new_user();
update auth.users set email_confirmed_at = now() where email_confirmed_at is null;   -- anyone already stuck waiting for a confirmation mail

-- 2) payment reminders. member_id null = a general reminder for everyone.
create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references members(id) on delete cascade,
  month text,
  body text not null check (char_length(body) between 5 and 400),
  sent_by uuid default auth.uid(),
  sent_at timestamptz not null default now()
);
alter table reminders enable row level security;
drop policy if exists reminders_read on reminders;
create policy reminders_read on reminders for select to authenticated using (
  is_staff() or member_id is null or member_id = (select member_id from profiles where id = auth.uid())
);
revoke insert, update, delete on reminders from authenticated, anon;   -- written only through send_reminder

create or replace function send_reminder(p_member uuid, p_month text, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('CASHIER');
  if p_member is not null and not exists (select 1 from members where id = p_member) then raise exception 'Unknown member'; end if;
  insert into reminders(member_id, month, body) values (p_member, left(coalesce(p_month, ''), 7), left(trim(coalesce(p_body, '')), 400));
  perform audit('reminder.send', jsonb_build_object('member', p_member, 'month', p_month));
end $$;
revoke all on function send_reminder(uuid, text, text) from public, anon;
grant execute on function send_reminder(uuid, text, text) to authenticated;
