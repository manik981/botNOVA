-- =============================================================================
-- BotNova V1 — Migration 002: Per-Bot Q&A Memory Cache
-- Saves latency and Gemini/LLM cost on repeated and paraphrased questions.
-- =============================================================================

create table if not exists public.bot_qa_cache (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  question_raw text not null check (char_length(question_raw) between 1 and 1000),
  question_normalized text not null check (char_length(question_normalized) between 1 and 1000),
  question_embedding vector(768),
  answer text not null check (char_length(answer) between 1 and 4000),
  hit_count int not null default 0 check (hit_count >= 0),
  created_at timestamptz not null default now(),
  last_hit_at timestamptz not null default now(),
  unique (bot_id, question_normalized)
);

create index if not exists idx_bot_qa_cache_bot_norm
  on public.bot_qa_cache (bot_id, question_normalized);

create index if not exists idx_bot_qa_cache_bot_hits
  on public.bot_qa_cache (bot_id, hit_count desc);

-- Note: No HNSW index on question_embedding in V1 (per-bot cache rows are small
-- and filtered by bot_id, matching the V1 Supabase Free 500 MB strategy).

-- Semantic paraphrase lookup over cached Q&A rows for one bot
create or replace function public.match_qa_cache(
  p_bot_id uuid,
  p_query_embedding vector(768),
  p_min_similarity double precision default 0.92
)
returns table (
  id uuid,
  answer text,
  cosine_similarity double precision
)
language sql
stable
set search_path = public
as $$
  select
    c.id,
    c.answer,
    (1 - (c.question_embedding <=> p_query_embedding))::double precision as cosine_similarity
  from public.bot_qa_cache c
  where c.bot_id = p_bot_id
    and c.question_embedding is not null
    and (1 - (c.question_embedding <=> p_query_embedding)) >= p_min_similarity
  order by c.question_embedding <=> p_query_embedding asc
  limit 1;
$$;

-- Atomic hit counter increment
create or replace function public.increment_qa_cache_hit(p_cache_id uuid)
returns void
language sql
set search_path = public
as $$
  update public.bot_qa_cache
  set
    hit_count = hit_count + 1,
    last_hit_at = now()
  where id = p_cache_id;
$$;

-- Explicit table grants for compatibility with newer Supabase projects
grant select, insert, update, delete on table public.bot_qa_cache to service_role;
grant select, delete on table public.bot_qa_cache to authenticated;

-- Restrict RPCs strictly to service_role (server-side only)
revoke all on function public.match_qa_cache(uuid, vector, double precision) from public, anon, authenticated;
grant execute on function public.match_qa_cache(uuid, vector, double precision) to service_role;

revoke all on function public.increment_qa_cache_hit(uuid) from public, anon, authenticated;
grant execute on function public.increment_qa_cache_hit(uuid) to service_role;

-- Row Level Security: owners can inspect or clear only their own bot's cache
alter table public.bot_qa_cache enable row level security;

drop policy if exists "bot_qa_cache_select_own" on public.bot_qa_cache;
create policy "bot_qa_cache_select_own" on public.bot_qa_cache
  for select using (
    exists (
      select 1 from public.bots b
      where b.id = bot_qa_cache.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "bot_qa_cache_delete_own" on public.bot_qa_cache;
create policy "bot_qa_cache_delete_own" on public.bot_qa_cache
  for delete using (
    exists (
      select 1 from public.bots b
      where b.id = bot_qa_cache.bot_id and b.owner_id = auth.uid()
    )
  );
