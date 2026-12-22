-- =============================================================================
-- BotNova V1 — Migration 003: Rolling 29-Day Bot Creation Quota (3 bots max)
-- Tracks bot creations in a rolling 29-day window so deleting a bot does NOT
-- restore creation quota until 29 days after that bot was created.
-- =============================================================================

create table if not exists public.bot_creation_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  bot_id uuid references public.bots(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bot_creation_events_owner_created
  on public.bot_creation_events (owner_id, created_at desc);

create unique index if not exists idx_bot_creation_events_bot_id_unique
  on public.bot_creation_events (bot_id)
  where bot_id is not null;

-- Backfill any existing free-plan bots so current accounts reflect their usage
insert into public.bot_creation_events (owner_id, bot_id, created_at)
select b.owner_id, b.id, b.created_at
from public.bots b
where b.plan = 'free'
on conflict (bot_id) where bot_id is not null do nothing;

-- Atomic per-owner rolling 29-day bot creation quota check & consume RPC
create or replace function public.consume_bot_creation_quota(
  p_owner_id uuid,
  p_window_days int default 29,
  p_max_creations int default 3
)
returns table (
  allowed boolean,
  event_id uuid,
  used int,
  quota_limit int,
  remaining int,
  reset_at timestamptz
)
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_days int := greatest(coalesce(p_window_days, 29), 1);
  v_limit int := greatest(coalesce(p_max_creations, 3), 1);
  v_cutoff timestamptz := v_now - make_interval(days => v_days);
  v_used int;
  v_oldest timestamptz;
  v_event_id uuid := null;
begin
  perform pg_advisory_xact_lock(hashtext('bot_creation_quota:' || p_owner_id::text));

  select count(*)::int, min(e.created_at)
  into v_used, v_oldest
  from public.bot_creation_events e
  where e.owner_id = p_owner_id
    and e.created_at > v_cutoff;

  if v_used >= v_limit then
    allowed := false;
    event_id := null;
    used := v_used;
    quota_limit := v_limit;
    remaining := 0;
    reset_at := v_oldest + make_interval(days => v_days);
    return next;
    return;
  end if;

  insert into public.bot_creation_events (owner_id, created_at)
  values (p_owner_id, v_now)
  returning id into v_event_id;

  v_used := v_used + 1;
  if v_oldest is null then
    v_oldest := v_now;
  end if;

  allowed := true;
  event_id := v_event_id;
  used := v_used;
  quota_limit := v_limit;
  remaining := greatest(v_limit - v_used, 0);
  reset_at := v_oldest + make_interval(days => v_days);
  return next;
end;
$$;

-- Grants: users can only read their own history; only service_role writes/prunes
grant select, insert, update, delete on table public.bot_creation_events to service_role;
grant select on table public.bot_creation_events to authenticated;

revoke all on function public.consume_bot_creation_quota(uuid, int, int) from public, anon, authenticated;
grant execute on function public.consume_bot_creation_quota(uuid, int, int) to service_role;

alter table public.bot_creation_events enable row level security;

drop policy if exists "bot_creation_events_select_own" on public.bot_creation_events;
create policy "bot_creation_events_select_own" on public.bot_creation_events
  for select using (owner_id = auth.uid());
