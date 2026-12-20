# BotNova

**BotNova** is a multi-tenant, embeddable **document-only RAG chatbot factory** built with Next.js (App Router, TypeScript), Tailwind CSS, Supabase (Auth, Postgres + `pgvector`, private Storage), Google Gemini embeddings (`768`-dim), and an OpenAI-compatible chat LLM gateway.

## Features
- **Strict Document-Only Q&A:** Hybrid retrieval combining `pgvector` cosine similarity and Postgres `'simple'` full-text search via Reciprocal Rank Fusion (RRF), preserving Hinglish terms, SKUs, error codes, and numbers.
- **Page Citations:** Inline `[file_name · Page X]` citations with structured source badges below every answer.
- **Deterministic Abstention & Lead Capture:** Out-of-scope, low-similarity queries skip the LLM call, log to `unanswered_logs`, and display an inline lead-capture form (`leads`).
- **Free-Tier Guardrails (Server-Side):**
  - `1` free-tier bot per account (`MAX_BOTS_PER_USER`)
  - Max PDF size `10 MB`, max `50` pages, max `100,000` ingested tokens per bot
  - `100` messages per bot (atomic Postgres counter with refund on transient upstream LLM failure)
  - `72-hour` trial window with **"Keep This Bot Live (Request Access)"** form
  - Daily cleanup cron (`GET /api/cron/cleanup`, `0 3 * * *`) protected by `CRON_SECRET`
- **Direct-to-Supabase Signed PDF Uploads:** Bypasses Vercel's 4.5 MB request body limit using private bucket `botnova-pdfs`.
- **1-Line Safe Embed Widget:** Zero-dependency `public/widget.js` inside an open Shadow DOM (zero `innerHTML`), lazy-loaded iframe on first click, responsive mobile sheet, dynamic CSP `frame-ancestors`, and short-lived HMAC-SHA256 session tokens.

## Local Development
```bash
npm install
npm run dev
```

## Required Environment Variables
Configure these in `.env` (local) and **Vercel → Project Settings → Environment Variables** (production):
- `NEXT_PUBLIC_APP_URL` — App origin (e.g., `http://localhost:3000` locally or your Vercel URL)
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable key *(or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)*
- `SUPABASE_SECRET_KEY` — Supabase secret key *(or `SUPABASE_SERVICE_ROLE_KEY`, server-only)*
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_EMBEDDING_MODEL` — Embedding model ID supporting `768`-dim output (e.g., `gemini-embedding-2`)
- `CHAT_API_KEY` — OpenAI-compatible chat provider API key
- `CHAT_BASE_URL` — OpenAI-compatible API base URL
- `CHAT_MODEL` — Active chat model ID
- `SESSION_SECRET` — Random 32-byte hex secret for HMAC session tokens
- `CRON_SECRET` — Random 32-byte hex secret for `/api/cron/cleanup`

Optional: `MAX_BOTS_PER_USER` (`1`), `MIN_SIMILARITY_THRESHOLD` (`0.35`), `DEMO_BOT_PUBLIC_ID`, `EVAL_BOT_PUBLIC_ID`.

## Embed Snippet
Add your website origin under **Dashboard → Customize & Embed → Allowed Domains**, then paste before `</body>`:
```html
<script src="https://<YOUR_BOTNOVA_DOMAIN>/widget.js" data-bot-id="pub_your_bot_id" async></script>
```

## Commands
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run offline Vitest suite (6 gates) |
| `npm run build` | Production Next.js build |
| `npm run eval:rag` | Run live RAG & jailbreak evaluation (requires live env keys) |
