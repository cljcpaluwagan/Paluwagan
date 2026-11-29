-- 009: Messages (Inbox / Sent). A MEMBER can only write to the Admin; Admin / Cashier can reply to one person.
-- Run AFTER 001-008. Payment reminders (007) still arrive in the member's Inbox as before.
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null default auth.uid() references auth.users(id) on delete cascade,
  to_user uuid references auth.users(id) on delete cascade,      -- null = the Admin
  body text not null check (char_length(body) between 1 and 400),
  sent_at timestamptz not null default now()
);
alter table messages enable row level security;
drop policy if exists messages_read on messages;
create policy messages_read on messages for select to authenticated using (
  sender = auth.uid() or to_user = auth.uid() or (to_user is null and app_role_of() = 'ADMIN')
);
revoke insert, update, delete on messages from authenticated, anon;   -- written only through send_message

create or replace function send_message(p_to uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
declare r app_role := app_role_of(); b text := left(trim(coalesce(p_body, '')), 400);
begin
  if r is null then raise exception 'Not allowed'; end if;
  if b = '' then raise exception 'Write your message first.'; end if;
  if r = 'MEMBER' then p_to := null;                                   -- members: Admin only
  elsif p_to is null or not exists (select 1 from profiles where id = p_to) then raise exception 'Choose who to reply to.'; end if;
  insert into messages(sender, to_user, body) values (auth.uid(), p_to, b);
end $$;
revoke all on function send_message(uuid, text) from public, anon;
grant execute on function send_message(uuid, text) to authenticated;
