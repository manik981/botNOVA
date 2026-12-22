# BotNova

**BotNova** is a multi-tenant **PDF chatbot builder** — it creates custom, embeddable support bots for your websites from your brochures, FAQs, or price lists. Every bot you build answers strictly from its uploaded PDFs with page numbers, asks for contact details when something is missing, and installs with one safe `<script>` tag.

## Key Features
- **Build Your Own Bots:** Create a customized bot with your own name, brand color, welcome message, avatar, corner position, and allowed website domains.
- **Reads Text, Tables & Embedded Images/Diagrams:** Extracts selectable PDF text with table-row preservation plus up to 6 deduplicated embedded JPEG images/diagrams using vision captioning (gracefully skipped if unsupported or unavailable).
- **Hybrid Search + Citations:** Combines `pgvector` cosine similarity (`768`-dim) with Postgres `'simple'` full-text search via Reciprocal Rank Fusion (RRF).
- **Clean Customer-Facing Chat:** Visitors see a natural support widget (`"Online · Ready to help"`, `"Hi! How can I help you today?"`, `"Built with BotNova"`) without exposing backend PDF/RAG details; unanswered questions politely ask for email or phone and save to **Leads**.
- **Short, Direct Answers:** Prompts guide bots to reply concisely (`2–4` sentences or `3–5` brief bullets) with inline source citations.
- **Owner Sharing & Install Tools:**
  - **Smart Website Allowlist:** Type `myclinic.com` to automatically allow both `https://myclinic.com` and `https://www.myclinic.com`.
  - **1-Click "Send to My Developer":** Forward clear, ready-to-paste install instructions via WhatsApp, Email, or Copy (with live message preview and allowed-website status).
  - **Instant QR Code:** Downloadable `512×512` PNG QR code (`margin: 4` ISO quiet zone, error correction `M`) for each bot's hosted link.
  - **3-Line Platform Guide:** Collapsible install steps for WordPress, Wix, Shopify, and Custom sites.
- **Per-Bot Q&A Memory Cache:** Exact normalized + semantic paraphrase (`>= 0.92`) cache (`bot_qa_cache`) returns repeated answers instantly with zero LLM cost; auto-cleared whenever PDFs are uploaded or deleted.
- **Free-Tier Limits (Server-Side):** `1` free bot per account, up to **`2` PDFs (`10 MB` combined total)**, `50` pages, `100,000` estimated tokens, `20` messages (atomic counter + refund on upstream `5xx`/timeout), `72-hour` trial window, and daily cleanup cron (`GET /api/cron/cleanup`, `0 3 * * *`).
- **Safe Embed Widget:** Zero-dependency `public/widget.js` inside an open Shadow DOM (zero `innerHTML`), lazy-loaded iframe on first click, responsive mobile view, dynamic CSP `frame-ancestors`, and 15-minute HMAC-SHA256 session tokens.

## Local Development
```bash
npm install
npm run dev
```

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
| `npm test` | Run offline Vitest suite (`7` files, `33` tests) |
| `npm run build` | Production Next.js build |
| `npm run eval:rag` | Run live RAG & jailbreak evaluation (requires live env keys) |
