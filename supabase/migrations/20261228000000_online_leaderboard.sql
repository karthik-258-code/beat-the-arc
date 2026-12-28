-- The online leaderboard. The game may only call the three functions at the end.

create table public.players (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 24 and name = btrim(name) and name = normalize(name, nfc) and name !~ '[[:cntrl:]<>&"''`]'),
  -- Names that differ only in capitals are the same name.
  name_key text not null generated always as (lower(name)) stored unique,
  -- The device that took the name keeps a random secret. Only its hash is here.
  secret_hash bytea not null,
  created_at timestamptz not null default now()
);

-- Each player's best run on each level and difficulty.
create table public.scores (
  player_id bigint not null references public.players (id) on delete cascade,
  level smallint not null check (level between 1 and 50),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  score integer not null check (score > 0 and score % 25 = 0),
  jumps integer not null check (jumps > 0),
  seconds numeric(5, 2) not null check (seconds > 0 and seconds <= 60),
  set_at timestamptz not null default now(),
  primary key (player_id, level, difficulty),
  -- A coin is worth 100, a jump costs 25, and no level holds more than 15 coins.
  constraint possible_score check (score + 25 * jumps <= 1500)
);
create index scores_board_idx on public.scores (level, difficulty, score desc, jumps, seconds);

alter table public.players enable row level security;
alter table public.scores enable row level security;
revoke all on public.players, public.scores from public, anon, authenticated;

-- Takes a name for this device. False when another device has it.
create function public.claim_name(p_name text, p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  hash bytea;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{32}$' then
    raise exception 'bad secret' using errcode = '22023';
  end if;
  hash := sha256(convert_to(p_secret, 'UTF8'));
  insert into public.players (name, secret_hash) values (p_name, hash) on conflict (name_key) do nothing;
  return exists (select 1 from public.players where name_key = lower(p_name) and secret_hash = hash);
end $$;

-- Keeps the run if it is this player's best. Returns the place of their best run, or 0 when the name is someone else's.
create function public.save_score(p_name text, p_secret text, p_level int, p_difficulty text, p_score int, p_jumps int, p_seconds numeric) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  player bigint;
  best public.scores;
begin
  if not public.claim_name(p_name, p_secret) then
    return 0;
  end if;
  select id into player from public.players where name_key = lower(p_name);
  insert into public.scores as s (player_id, level, difficulty, score, jumps, seconds)
  values (player, p_level, p_difficulty, p_score, p_jumps, p_seconds)
  on conflict (player_id, level, difficulty) do update
    set score = excluded.score, jumps = excluded.jumps, seconds = excluded.seconds, set_at = now()
    where (excluded.score, -excluded.jumps, -excluded.seconds) > (s.score, -s.jumps, -s.seconds);
  select * into best from public.scores where player_id = player and level = p_level and difficulty = p_difficulty;
  return 1 + (
    select count(*) from public.scores o
    where o.level = p_level and o.difficulty = p_difficulty
      and (o.score, -o.jumps, -o.seconds) > (best.score, -best.jumps, -best.seconds)
  );
end $$;

-- The ten best players on each difficulty of a level.
create function public.top_scores(p_level int)
returns table (difficulty text, name text, score int, jumps int, seconds numeric)
language sql stable security definer set search_path = '' as $$
  select d.difficulty, t.name, t.score, t.jumps, t.seconds
  from (values ('easy'), ('medium'), ('hard')) as d (difficulty)
  cross join lateral (
    select p.name, s.score, s.jumps, s.seconds, s.set_at
    from public.scores s join public.players p on p.id = s.player_id
    where s.level = p_level and s.difficulty = d.difficulty
    order by s.score desc, s.jumps, s.seconds, s.set_at
    limit 10
  ) t
  order by d.difficulty, t.score desc, t.jumps, t.seconds, t.set_at;
$$;

revoke execute on function public.claim_name, public.save_score, public.top_scores from public, authenticated;
grant execute on function public.claim_name, public.save_score, public.top_scores to anon;
