-- 004: security hardening + the group payment account (GCash / Maya / bank) with QR text.
-- Run AFTER 001, 002 and 003, in the same Supabase project. Safe to run once.

-- 1) Only approved members and staff may read settings (before: any signed-in account, even one still waiting for approval, could read payment details)
drop policy if exists s_read on app_settings;
create policy s_read on app_settings for select using (has_access());

-- 2) payment account columns. Writes ONLY through set_pay_account (checked, audited). Only the TEXT inside the QR is stored, never a picture.
alter table app_settings
  add column if not exists pay_method text, add column if not exists pay_name text, add column if not exists pay_number text,
  add column if not exists pay_qr text, add column if not exists pay_updated_at timestamptz, add column if not exists pay_updated_by uuid;

-- 3) QR Ph checksum (CRC16-CCITT) so an edited or damaged QR text is refused by the database too
create or replace function emv_crc_ok(p text) returns boolean language plpgsql immutable set search_path = public as $$
declare crc int := 65535; i int; j int; b int; body text;
begin
  if p is null or char_length(p) < 30 then return false; end if;
  body := left(p, char_length(p) - 4);
  if right(body, 4) <> '6304' then return false; end if;
  for i in 1..char_length(body) loop
    b := ascii(substr(body, i, 1)); if b > 127 then return false; end if;
    crc := crc # (b << 8);
    for j in 1..8 loop
      if (crc & 32768) <> 0 then crc := ((crc << 1) # 4129) & 65535; else crc := (crc << 1) & 65535; end if;
    end loop;
  end loop;
  return lpad(upper(to_hex(crc)), 4, '0') = upper(right(p, 4));
end $$;

create or replace function set_pay_account(p_method text, p_name text, p_number text, p_qr text) returns void language plpgsql security definer set search_path = public as $$
declare m text := left(trim(coalesce(p_method, '')), 20); n text := left(regexp_replace(trim(coalesce(p_name, '')), '[<>{}]', '', 'g'), 80);
        num text := regexp_replace(trim(coalesce(p_number, '')), '[\s()-]', '', 'g'); q text := nullif(trim(coalesce(p_qr, '')), ''); old app_settings;
begin perform must_be('ADMIN', 'CASHIER');
  num := regexp_replace(num, '^\+', ''); if num ~ '^639\d{9}$' then num := '0' || substr(num, 3); end if;
  if char_length(m) < 2 then raise exception 'Choose GCash, Maya or the bank'; end if;
  if char_length(n) < 2 then raise exception 'Enter the account name'; end if;
  if m in ('GCash', 'Maya', 'GoTyme', 'SeaBank') then
    if num !~ '^09\d{9}$' then raise exception 'Enter the 11-digit mobile number (09XX XXX XXXX)'; end if;
  elsif num !~ '^\d{6,25}$' then raise exception 'Enter the account number (digits only)'; end if;
  if q is not null then
    if char_length(q) > 700 or q !~ '^[\x20-\x7e]+$' or q not like '000201%' then raise exception 'That is not a QR Ph payment code'; end if;
    if substr(q, 7, 6) <> '010211' then raise exception 'Use the reusable Receive Money QR, not a single-payment QR'; end if;
    if not emv_crc_ok(q) then raise exception 'The QR failed its safety check. Take a new screenshot'; end if;
  end if;
  select * into old from app_settings where id = 1;
  update app_settings set pay_method = m, pay_name = n, pay_number = num, pay_qr = q, pay_updated_at = now(), pay_updated_by = auth.uid() where id = 1;
  -- changing where the money goes is the most sensitive edit in the app: it is always logged (last 4 digits only) and members see the change date
  perform audit('settings.pay_account', jsonb_build_object('method', m, 'name', n, 'number_tail', right(num, 4), 'old_tail', right(coalesce(old.pay_number, ''), 4), 'has_qr', q is not null, 'qr_changed', old.pay_qr is distinct from q));
end $$;
revoke all on function set_pay_account(text, text, text, text), emv_crc_ok(text) from public, anon;
grant execute on function set_pay_account(text, text, text, text) to authenticated;
revoke all on function emv_crc_ok(text) from authenticated;

-- 5) the app no longer saves receipt pictures (they are read on the phone and thrown away): close the upload door. Old pictures can still be opened.
drop policy if exists proofs_upload on storage.objects;

-- 6) slow down abuse: at most 12 payments a day and 6 waiting per account
create or replace function limit_payment_rate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from payment_submissions where submitted_by = new.submitted_by and submitted_at > now() - interval '1 day') >= 12 then raise exception 'Too many payments sent today. Try again tomorrow.'; end if;
  if (select count(*) from payment_submissions where submitted_by = new.submitted_by and status = 'PENDING') >= 6 then raise exception 'You already have several payments waiting for approval.'; end if;
  return new;
end $$;
drop trigger if exists pay_rate on payment_submissions;
create trigger pay_rate before insert on payment_submissions for each row execute function limit_payment_rate();
revoke all on function limit_payment_rate() from public, anon, authenticated;

-- 7) size limits so nobody can stuff the settings row with huge files
alter table app_settings drop constraint if exists logo_size, drop constraint if exists bg_size;
alter table app_settings add constraint logo_size check (logo_data is null or char_length(logo_data) < 600000) not valid;
alter table app_settings add constraint bg_size check (bg_data is null or char_length(bg_data) < 2500000) not valid;
