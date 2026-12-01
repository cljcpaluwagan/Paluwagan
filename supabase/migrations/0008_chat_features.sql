-- Messenger-style chat: read receipts (Seen), unsend (delete), emoji reactions.
alter table public.messages
  add column if not exists read_at    timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists reactions  jsonb not null default '{}'::jsonb;   -- { "<user-id>": "❤️" }

-- an unsent message keeps its row but loses its text, so allow an empty body only when deleted
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check ((deleted_at is not null and length(body) <= 1000) or length(body) between 1 and 1000);

-- Everything below goes through security-definer functions so nobody can edit other people's messages directly.

-- mark everything the OTHER side sent in this thread as read (customer = own thread, admin = any thread)
create or replace function public.mark_thread_read(p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.is_admin();
begin
  if not v_admin and p_customer <> auth.uid() then raise exception 'not allowed'; end if;
  update public.messages set read_at = now()
   where customer_id = p_customer and read_at is null and deleted_at is null
     and sender_role = case when v_admin then 'client' else 'admin' end;
end $$;

-- unsend: only the sender (customer for client messages, any admin for admin messages)
create or replace function public.delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if not found then raise exception 'message not found'; end if;
  if not ((m.sender_role = 'client' and m.customer_id = auth.uid()) or (m.sender_role = 'admin' and public.is_admin())) then
    raise exception 'not allowed';
  end if;
  update public.messages set deleted_at = now(), body = '', reactions = '{}'::jsonb where id = p_id;
end $$;

-- react: p_emoji = null removes my reaction; sending the same emoji again also removes it
create or replace function public.react_message(p_id uuid, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages; cur text;
begin
  select * into m from public.messages where id = p_id;
  if not found or m.deleted_at is not null then raise exception 'message not found'; end if;
  if not (m.customer_id = auth.uid() or public.is_admin()) then raise exception 'not allowed'; end if;
  if p_emoji is not null and char_length(p_emoji) > 8 then raise exception 'bad emoji'; end if;
  cur := m.reactions ->> auth.uid()::text;
  if p_emoji is null or p_emoji = cur then
    update public.messages set reactions = reactions - auth.uid()::text where id = p_id;
  else
    update public.messages set reactions = reactions || jsonb_build_object(auth.uid()::text, p_emoji) where id = p_id;
  end if;
end $$;

grant execute on function public.mark_thread_read(uuid), public.delete_message(uuid), public.react_message(uuid, text) to authenticated;
