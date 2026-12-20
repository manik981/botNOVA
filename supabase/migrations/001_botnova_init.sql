-- =============================================================================
-- BotNova V1 — Initial Idempotent Database Schema
-- Target: Supabase Postgres (Free 500 MB tier friendly)
-- =============================================================================

-- 1. Extensions
create extension if not exists vector;
create extension if not exists pgcrypto;

-- 2. Tables

create table if not exists public.bots (
  id uuid primary key default gen_random_uuid(),
  public_bot_id text unique not null
    check (public_bot_id ~ '^pub_[a-f0-9]{16,64}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  primary_color text not null default '#2563eb'
    check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  welcome_msg text not null default 'Hi! Ask me anything from the uploaded documents.'
    check (char_length(welcome_msg) <= 400),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  position text not null default 'right' check (position in ('right', 'left')),
  allowed_domains text[] not null default '{}',
  plan text not null default 'free' check (plan in ('free', 'paid', 'byok')),
  status text not null default 'active' check (status in ('draft', 'active', 'expired', 'suspended')),
  -- Reserved for Phase 2 BYOK (unused in V1 UI)
  api_key_encrypted text,
  msg_limit int not null default 100 check (msg_limit >= 0),
  msg_used int not null default 0 check (msg_used >= 0),
  max_file_bytes bigint not null default 10485760 check (max_file_bytes > 0),
  max_pages int not null default 50 check (max_pages > 0),
  max_tokens_ingested int not null default 100000 check (max_tokens_ingested > 0),
  expires_at timestamptz not null default (now() + interval '72 hours'),
  created_at timestamptz not null default now()
);

create index if not exists idx_bots_owner_id on public.bots (owner_id);
create index if not exists idx_bots_public_bot_id on public.bots (public_bot_id);
create index if not exists idx_bots_plan_expires_at on public.bots (plan, expires_at);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  page_count int check (page_count is null or page_count >= 0),
  token_count int check (token_count is null or token_count >= 0),
  status text not null default 'uploading'
    check (status in ('uploading', 'pending', 'processing', 'ready', 'failed')),
  error_msg text,
  created_at timestamptz not null default now()
);

create index if not exists idx_documents_bot_id on public.documents (bot_id);
create index if not exists idx_documents_status_created_at on public.documents (status, created_at);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  content text not null,
  page_number int check (page_number is null or page_number >= 1),
  chunk_index int not null check (chunk_index >= 0),
  embedding_model text not null,
  embedding vector(768),
  -- 'simple' dictionary preserves Hinglish terms, SKUs, error codes, and numbers
  fts tsvector generated always as (to_tsvector('simple', content)) stored,
  created_at timestamptz not null default now()
);

create index if not exists idx_document_chunks_bot_id on public.document_chunks (bot_id);
create index if not exists idx_document_chunks_document_id on public.document_chunks (document_id);
create index if not exists idx_document_chunks_fts on public.document_chunks using gin (fts);

-- NOTE: HNSW index intentionally omitted in V1 to save RAM/disk on Supabase Free (500 MB cap).
-- Raw vector(768) is ~3 KB/chunk; adding an HNSW graph adds roughly 1x extra storage/RAM
-- (~6 KB+/chunk total). Because every query filters by bot_id (~100-200 chunks per free bot),
-- a per-bot filtered sequential scan takes only a few milliseconds.
-- Re-enable in Phase 2 when per-bot or global chunk volume warrants it:
-- create index if not exists idx_document_chunks_embedding_hnsw
--   on public.document_chunks using hnsw (embedding vector_cosine_ops)
--   with (m = 16, ef_construction = 64);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  contact text not null check (char_length(contact) between 3 and 200),
  question text check (question is null or char_length(question) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_bot_id_created_at on public.leads (bot_id, created_at desc);

create table if not exists public.unanswered_logs (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 1000),
  top_similarity double precision,
  created_at timestamptz not null default now()
);

create index if not exists idx_unanswered_logs_bot_id_created_at
  on public.unanswered_logs (bot_id, created_at desc);

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid references public.bots(id) on delete set null,
  contact text not null check (char_length(contact) between 3 and 200),
  expected_monthly_budget text check (expected_monthly_budget is null or char_length(expected_monthly_budget) <= 100),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_access_requests_created_at
  on public.access_requests (created_at desc);

create table if not exists public.rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null,
  request_count int not null check (request_count >= 0)
);

create index if not exists idx_rate_limit_buckets_window_start
  on public.rate_limit_buckets (window_start);

-- 3. RPC Functions (strict search_path, service_role only)

create or replace function public.match_chunks_hybrid(
  p_bot_id uuid,
  p_query_text text,
  p_query_embedding vector(768),
  p_match_count int default 5,
  p_rrf_k int default 60
)
returns table (
  chunk_id uuid,
  document_id uuid,
  file_name text,
  content text,
  page_number int,
  cosine_similarity double precision,
  kw_matched boolean,
  rrf_score double precision
)
language sql
stable
set search_path = public
as $$
  with
    safe_query as (
      select websearch_to_tsquery('simple', coalesce(nullif(trim(p_query_text), ''), '')) as tsq
    ),
    vec_candidates as (
      select
        dc.id as chunk_id,
        dc.document_id,
        d.file_name,
        dc.content,
        dc.page_number,
        (1 - (dc.embedding <=> p_query_embedding))::double precision as cosine_similarity,
        row_number() over (order by dc.embedding <=> p_query_embedding asc) as vec_rank
      from public.document_chunks dc
      inner join public.documents d on d.id = dc.document_id
      where dc.bot_id = p_bot_id
        and d.status = 'ready'
        and dc.embedding is not null
      order by dc.embedding <=> p_query_embedding asc
      limit 20
    ),
    fts_candidates as (
      select
        dc.id as chunk_id,
        dc.document_id,
        d.file_name,
        dc.content,
        dc.page_number,
        (1 - (dc.embedding <=> p_query_embedding))::double precision as cosine_similarity,
        row_number() over (order by ts_rank_cd(dc.fts, sq.tsq) desc) as fts_rank
      from public.document_chunks dc
      inner join public.documents d on d.id = dc.document_id
      cross join safe_query sq
      where dc.bot_id = p_bot_id
        and d.status = 'ready'
        and sq.tsq <> ''::tsquery
        and dc.fts @@ sq.tsq
      order by ts_rank_cd(dc.fts, sq.tsq) desc
      limit 20
    ),
    combined as (
      select
        coalesce(v.chunk_id, f.chunk_id) as chunk_id,
        coalesce(v.document_id, f.document_id) as document_id,
        coalesce(v.file_name, f.file_name) as file_name,
        coalesce(v.content, f.content) as content,
        coalesce(v.page_number, f.page_number) as page_number,
        coalesce(v.cosine_similarity, f.cosine_similarity, 0.0)::double precision as cosine_similarity,
        (f.chunk_id is not null) as kw_matched,
        (
          coalesce(1.0 / (greatest(p_rrf_k, 1) + v.vec_rank), 0.0) +
          coalesce(1.0 / (greatest(p_rrf_k, 1) + f.fts_rank), 0.0)
        )::double precision as rrf_score
      from vec_candidates v
      full outer join fts_candidates f on v.chunk_id = f.chunk_id
    )
  select
    c.chunk_id,
    c.document_id,
    c.file_name,
    c.content,
    c.page_number,
    c.cosine_similarity,
    c.kw_matched,
    c.rrf_score
  from combined c
  order by c.rrf_score desc, c.cosine_similarity desc
  limit least(greatest(coalesce(p_match_count, 5), 1), 20);
$$;

create or replace function public.consume_bot_message(p_bot_id uuid)
returns table (
  msg_used int,
  msg_limit int,
  expires_at timestamptz
)
language sql
set search_path = public
as $$
  update public.bots b
  set msg_used = b.msg_used + 1
  where b.id = p_bot_id
    and b.status = 'active'
    and now() <= b.expires_at
    and b.msg_used < b.msg_limit
  returning b.msg_used, b.msg_limit, b.expires_at;
$$;

create or replace function public.refund_bot_message(p_bot_id uuid)
returns table (
  msg_used int,
  msg_limit int
)
language sql
set search_path = public
as $$
  update public.bots b
  set msg_used = greatest(b.msg_used - 1, 0)
  where b.id = p_bot_id
  returning b.msg_used, b.msg_limit;
$$;

create or replace function public.check_and_increment_rate_limit(
  p_bucket_key text,
  p_window_seconds int,
  p_max_requests int
)
returns table (
  allowed boolean,
  remaining int,
  reset_at timestamptz
)
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(p_window_seconds, 1));
  v_row public.rate_limit_buckets%rowtype;
begin
  insert into public.rate_limit_buckets (bucket_key, window_start, request_count)
  values (p_bucket_key, v_now, 1)
  on conflict (bucket_key) do update
  set
    window_start = case
      when public.rate_limit_buckets.window_start + v_window <= v_now then v_now
      else public.rate_limit_buckets.window_start
    end,
    request_count = case
      when public.rate_limit_buckets.window_start + v_window <= v_now then 1
      else public.rate_limit_buckets.request_count + 1
    end
  returning * into v_row;

  allowed := v_row.request_count <= p_max_requests;
  remaining := greatest(p_max_requests - v_row.request_count, 0);
  reset_at := v_row.window_start + v_window;
  return next;
end;
$$;

-- Explicit table grants (ensures compatibility with newer Supabase projects
-- where SQL-Editor-created tables do not auto-grant privileges to service_role)
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.bots,
  public.documents,
  public.document_chunks,
  public.leads,
  public.unanswered_logs,
  public.access_requests,
  public.rate_limit_buckets
to service_role;

grant select, insert, update, delete on table public.bots to authenticated;
grant select, insert, update, delete on table public.documents to authenticated;
grant select, delete on table public.document_chunks to authenticated;
grant select, delete on table public.leads to authenticated;
grant select, delete on table public.unanswered_logs to authenticated;
grant select on table public.access_requests to authenticated;

-- Restrict RPC execution strictly to service_role (server-side only)
revoke all on function public.match_chunks_hybrid(uuid, text, vector, int, int) from public, anon, authenticated;
grant execute on function public.match_chunks_hybrid(uuid, text, vector, int, int) to service_role;

revoke all on function public.consume_bot_message(uuid) from public, anon, authenticated;
grant execute on function public.consume_bot_message(uuid) to service_role;

revoke all on function public.refund_bot_message(uuid) from public, anon, authenticated;
grant execute on function public.refund_bot_message(uuid) to service_role;

revoke all on function public.check_and_increment_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_and_increment_rate_limit(text, int, int) to service_role;

-- 4. Row Level Security (RLS)

alter table public.bots enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.leads enable row level security;
alter table public.unanswered_logs enable row level security;
alter table public.access_requests enable row level security;
alter table public.rate_limit_buckets enable row level security;

-- bots: owner only
drop policy if exists "bots_select_own" on public.bots;
create policy "bots_select_own" on public.bots
  for select using (owner_id = auth.uid());

drop policy if exists "bots_insert_own" on public.bots;
create policy "bots_insert_own" on public.bots
  for insert with check (owner_id = auth.uid());

drop policy if exists "bots_update_own" on public.bots;
create policy "bots_update_own" on public.bots
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "bots_delete_own" on public.bots;
create policy "bots_delete_own" on public.bots
  for delete using (owner_id = auth.uid());

-- documents: owner of parent bot only
drop policy if exists "documents_select_own" on public.documents;
create policy "documents_select_own" on public.documents
  for select using (
    exists (
      select 1 from public.bots b
      where b.id = documents.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "documents_insert_own" on public.documents;
create policy "documents_insert_own" on public.documents
  for insert with check (
    exists (
      select 1 from public.bots b
      where b.id = documents.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "documents_update_own" on public.documents;
create policy "documents_update_own" on public.documents
  for update using (
    exists (
      select 1 from public.bots b
      where b.id = documents.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "documents_delete_own" on public.documents;
create policy "documents_delete_own" on public.documents
  for delete using (
    exists (
      select 1 from public.bots b
      where b.id = documents.bot_id and b.owner_id = auth.uid()
    )
  );

-- document_chunks: owner read/delete only (writes via service_role ingestion)
drop policy if exists "document_chunks_select_own" on public.document_chunks;
create policy "document_chunks_select_own" on public.document_chunks
  for select using (
    exists (
      select 1 from public.bots b
      where b.id = document_chunks.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "document_chunks_delete_own" on public.document_chunks;
create policy "document_chunks_delete_own" on public.document_chunks
  for delete using (
    exists (
      select 1 from public.bots b
      where b.id = document_chunks.bot_id and b.owner_id = auth.uid()
    )
  );

-- leads: owner read/delete only (public inserts via service_role after HMAC/rate-limit check)
drop policy if exists "leads_select_own" on public.leads;
create policy "leads_select_own" on public.leads
  for select using (
    exists (
      select 1 from public.bots b
      where b.id = leads.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "leads_delete_own" on public.leads;
create policy "leads_delete_own" on public.leads
  for delete using (
    exists (
      select 1 from public.bots b
      where b.id = leads.bot_id and b.owner_id = auth.uid()
    )
  );

-- unanswered_logs: owner read/delete only (writes via service_role)
drop policy if exists "unanswered_logs_select_own" on public.unanswered_logs;
create policy "unanswered_logs_select_own" on public.unanswered_logs
  for select using (
    exists (
      select 1 from public.bots b
      where b.id = unanswered_logs.bot_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "unanswered_logs_delete_own" on public.unanswered_logs;
create policy "unanswered_logs_delete_own" on public.unanswered_logs
  for delete using (
    exists (
      select 1 from public.bots b
      where b.id = unanswered_logs.bot_id and b.owner_id = auth.uid()
    )
  );

-- access_requests: owner can read their own bot's requests (writes via service_role)
drop policy if exists "access_requests_select_own" on public.access_requests;
create policy "access_requests_select_own" on public.access_requests
  for select using (
    bot_id is not null and exists (
      select 1 from public.bots b
      where b.id = access_requests.bot_id and b.owner_id = auth.uid()
    )
  );

-- rate_limit_buckets: no anon/authenticated policies (service_role only)

-- =============================================================================
-- 5. Storage Bucket Notes (Private Bucket: botnova-pdfs)
-- =============================================================================
-- Create the private bucket in Supabase Dashboard -> Storage -> New bucket:
--   Name: botnova-pdfs
--   Public: OFF (Private)
--   File size limit: 10 MB (10485760 bytes)
--   Allowed MIME types: application/pdf
--
-- Alternatively, run in SQL Editor:
-- insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- values ('botnova-pdfs', 'botnova-pdfs', false, 10485760, array['application/pdf'])
-- on conflict (id) do nothing;
--
-- Because all signed upload URLs, ingestion downloads, deletions, and cron cleanups
-- execute server-side using the service_role key after verifying ownership in Postgres,
-- keeping zero public/anon storage policies ensures PDFs are strictly private by default.
