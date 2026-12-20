# BotNova

**BotNova** is a multi-tenant **PDF chatbot builder** — it creates custom, embeddable support bots for your websites from your brochures, FAQs, or price lists. Every bot you build answers strictly from its uploaded PDFs with page numbers, asks for contact details when something is missing, and installs with one safe `<script>` tag.

## Key Features
- **Build Your Own Bots:** Create a customized bot with your own name, brand color, welcome message, avatar, corner position, and allowed website domains.
- **Reads Text, Tables & Embedded Images/Diagrams:** Extracts selectable PDF text with table-row preservation plus up to 6 deduplicated embedded JPEG images/diagrams using vision captioning (gracefully skipped if unsupported or unavailable).
- **Hybrid Search + Citations:** Combines `pgvector` cosine similarity (`768`-dim) with Postgres `'simple'` full-text search via Reciprocal Rank Fusion (RRF).
- **English-Only Strict Abstention & Lead Capture:** Out-of-scope questions return a polite English refusal and offer an inline email/phone capture form saved to **Leads**.
- **Owner Sharing & Install Tools:**
  - **Smart Website Allowlist:** Type `myclinic.com` to automatically allow both `https://myclinic.com` and `https://www.myclinic.com`.
  - **1-Click "Send to My Developer":** Forward pre-written install instructions via WhatsApp, Email, or Copy.
  - **Instant QR Code:** Downloadable client-side PNG QR code for each bot's hosted link.
  - **3-Line Platform Guide:** Collapsible install steps for WordPress, Wix, Shopify, and Custom sites.
- **Free-Tier Limits (Server-Side):** `1` free bot per account, `10 MB` PDF, `50` pages, `100,000` estimated tokens, `100` messages (atomic counter + refund on upstream `5xx`/timeout), `72-hour` trial window, and daily cleanup cron (`GET /api/cron/cleanup`, `0 3 * * *`).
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
| `npm test` | Run offline Vitest suite (`7` files, `32` tests) |
| `npm run build` | Production Next.js build |
| `npm run eval:rag` | Run live RAG & jailbreak evaluation (requires live env keys) |
