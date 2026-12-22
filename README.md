# BotNova

**BotNova** is a multi-tenant **PDF chatbot builder** — it creates custom, embeddable support bots for your websites from your brochures, FAQs, or price lists. Every bot you build answers strictly from its uploaded PDFs, asks for contact details when something is missing, and installs with one safe `<script>` tag.

## Key Features
- **Build Your Own Bots:** Create a customized bot with your own name, brand color, welcome message, avatar, corner position, and allowed website domains.
- **Reads Text, Tables & Embedded Images/Diagrams:** Extracts selectable PDF text with table-row preservation plus up to 6 deduplicated embedded JPEG images/diagrams using vision captioning (gracefully skipped if unsupported or unavailable).
- **Hybrid Search + Grounded Answers:** Combines `pgvector` cosine similarity (`768`-dim) with Postgres `'simple'` full-text search via Reciprocal Rank Fusion (RRF), returning short, direct replies (`2–4` sentences or `3–5` brief bullets).
- **Clean Customer-Facing Chat:** Visitors see a natural support widget (`"Online · Ready to help"`, `"Hi! How can I help you today?"`, `"Built with BotNova"`) without exposing internal PDF filenames or document references; unanswered questions politely ask for email or phone and save to **Leads**.
- **Owner Sharing & Install Tools:**
  - **Smart Website Allowlist:** Type `myclinic.com` to automatically allow both `https://myclinic.com` and `https://www.myclinic.com`.
  - **1-Click "Send to My Developer":** Forward clear, ready-to-paste install instructions via WhatsApp, Email, or Copy (with live message preview and allowed-website status).
  - **Instant QR Code:** Downloadable `512×512` PNG QR code (`margin: 4` ISO quiet zone, error correction `M`) for each bot's hosted link.
  - **Universal Setup Q&A & Platform Guide:** Step-by-step install steps on `/` (`#faq`) and inside Dashboard for WordPress, Shopify, Wix, Squarespace, Webflow, Next.js/React, and plain HTML.
- **Per-Bot Q&A Memory Cache:** Exact normalized + semantic paraphrase (`>= 0.92`) cache (`bot_qa_cache`) returns repeated answers instantly with zero LLM cost; auto-cleared whenever PDFs are uploaded or deleted.
- **Free-Tier Limits (Server-Side):** `1` active free bot per account and max `3` bot creations per `29-day` rolling window (deleted bots still count until 29 days pass), up to **`2` PDFs (`10 MB` combined total)**, `50` pages, `20,000` estimated tokens, `20` messages (atomic counter + refund on upstream `5xx`/timeout), `72-hour` trial window, and daily cleanup cron (`GET /api/cron/cleanup`, `0 3 * * *`).
- **Safe Embed Widget:** Zero-dependency `public/widget.js` inside an open Shadow DOM (zero `innerHTML`), lazy-loaded iframe on first click, responsive mobile view, dynamic CSP `frame-ancestors`, and 15-minute HMAC-SHA256 session tokens.

## Local Development
```bash
npm install
npm run dev
```

## Database Migrations
Run these idempotent SQL migrations in order in the **Supabase SQL Editor**:
1. `supabase/migrations/001_botnova_init.sql` — Core tables, `pgvector` + FTS hybrid search RPC, atomic message quota & rate-limit RPCs, and RLS.
2. `supabase/migrations/002_botnova_qa_cache.sql` — Per-bot Q&A memory cache (`bot_qa_cache`) & semantic match RPC.
3. `supabase/migrations/003_botnova_bot_creation_quota.sql` — Rolling 29-day bot creation limit (`bot_creation_events` & `consume_bot_creation_quota` RPC).

## Required Environment Variables
Set these in `.env` (local) and **Vercel → Project Settings → Environment Variables** (production):
- `NEXT_PUBLIC_APP_URL` — Live app origin (e.g., `https://bot-nova-ivory.vercel.app`)
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable key *(or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)*
- `SUPABASE_SECRET_KEY` — Supabase secret key *(or `SUPABASE_SERVICE_ROLE_KEY`, server-only)*
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_EMBEDDING_MODEL` — Embedding model ID supporting `768`-dim output (e.g., `gemini-embedding-2`)
- `CHAT_API_KEY` — OpenAI-compatible chat provider API key
- `CHAT_BASE_URL` — OpenAI-compatible API base URL
- `CHAT_MODEL` — Active chat model ID (supports reasoning-disable & vision when available)
- `SESSION_SECRET` — Random 32-byte hex secret for HMAC session tokens
- `CRON_SECRET` — Random 32-byte hex secret for `/api/cron/cleanup`

Optional: `MAX_BOTS_PER_USER` (`1`), `MIN_SIMILARITY_THRESHOLD` (`0.35`, recommended `~0.62` for `gemini-embedding-2`), `DEMO_BOT_PUBLIC_ID`, `EVAL_BOT_PUBLIC_ID`.

## Embed Snippet
Add your website under **Dashboard → Customize & Embed → Allowed Websites**, then paste before `</body>`:
```html
<script src="https://<YOUR_BOTNOVA_DOMAIN>/widget.js" data-bot-id="pub_your_bot_id" async></script>
```

## Commands
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run offline Vitest suite (`10` files, `44` tests) |
| `npm run build` | Production Next.js build |
| `npm run eval:rag` | Run live RAG & jailbreak evaluation (requires live env keys) |
