-- Signing in with a name and a four-digit code, such as a birthday. A name then works on any device.

alter table public.players
  -- Empty until the player chooses a code. bcrypt keeps the codes from being read out of the table quickly.
  add column code_hash text,
  add column wrong_codes integer not null default 0,
  add column locked_until timestamptz;

-- Devices that have signed in to a name with its code. The device that took the name is in players.
create table public.player_devices (
  player_id bigint not null references public.players (id) on delete cascade,
  secret_hash bytea not null,
  primary key (player_id, secret_hash)
);
alter table public.player_devices enable row level security;
revoke all on public.player_devices from public, anon, authenticated;

-- As before, and it also knows the devices that signed in with the code.
create or replace function public.claim_name(p_name text, p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  hash bytea;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{32}$' then
    raise exception 'bad secret' using errcode = '22023';
  end if;
  hash := sha256(convert_to(p_secret, 'UTF8'));
  insert into public.players (name, secret_hash) values (p_name, hash) on conflict (name_key) do nothing;
  return exists (
    select 1 from public.players p
    where p.name_key = lower(p_name)
      and (p.secret_hash = hash or exists (select 1 from public.player_devices d where d.player_id = p.id and d.secret_hash = hash))
  );
end $$;

-- 'new': the name was free and is now this player's. 'ok': the code is right.
-- 'wrong': it is not. 'locked': too many wrong codes, so wait.
-- 'taken': the name is from before there were codes, and only its own device can choose one.
create function public.sign_in(p_name text, p_code text, p_secret text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  hash bytea;
  player public.players;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{32}$' or p_code is null or p_code !~ '^[0-9]{4}$' then
    raise exception 'bad sign-in' using errcode = '22023';
  end if;
  hash := sha256(convert_to(p_secret, 'UTF8'));
  insert into public.players (name, secret_hash, code_hash)
  values (p_name, hash, extensions.crypt(p_code, extensions.gen_salt('bf', 8)))
  on conflict (name_key) do nothing;
  if found then
    return 'new';
  end if;

  -- One try at a time for each name, so that many at once cannot get around the limit.
  select * into player from public.players where name_key = lower(p_name) for update;
  if player.code_hash is null then
    if player.secret_hash <> hash then
      return 'taken';
    end if;
    update public.players set code_hash = extensions.crypt(p_code, extensions.gen_salt('bf', 8)) where id = player.id;
    return 'ok';
  end if;
  if player.locked_until > now() then
    return 'locked';
  end if;
  if extensions.crypt(p_code, player.code_hash) <> player.code_hash then
    -- Every fifth wrong code closes the name for 10 minutes, then 20, then 40, and at most an hour.
    update public.players set
      wrong_codes = wrong_codes + 1,
      locked_until = case when (wrong_codes + 1) % 5 = 0
        then now() + least(interval '1 hour', interval '10 minutes' * power(2, least((wrong_codes + 1) / 5 - 1, 3))) end
    where id = player.id;
    return 'wrong';
  end if;
  update public.players set wrong_codes = 0, locked_until = null where id = player.id;
  if player.secret_hash <> hash then
    insert into public.player_devices (player_id, secret_hash) values (player.id, hash) on conflict do nothing;
  end if;
  return 'ok';
end $$;

revoke execute on function public.sign_in from public, authenticated;
grant execute on function public.sign_in to anon;
