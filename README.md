<div align="center">

# 尺素 · Chisu

**An ink-and-paper anonymous Q&A letterbox crafted with Next.js, Neon Postgres, and Vercel.**

*Some words need no signature — write freely on ruled rice paper, and await a thoughtful reply.*

<p>
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fouyangyanhuo%2FQ-Asys&env=DATABASE_URL,AUTH_SECRET,IP_SALT,AUTH_GITHUB_ID,AUTH_GITHUB_SECRET,ALLOWED_GITHUB_LOGIN&envDescription=Database%2C%20session%20signing%2C%20IP%20hashing%2C%20and%20GitHub%20OAuth%20settings&project-name=chisu-qa&repository-name=chisu-qa">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Neon-Postgres-00e599?logo=postgresql" alt="Neon Postgres" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?logo=three.js" alt="Three.js" />
</p>

<br />

<img src="./docs/screenshots/home-day.png" alt="Chisu Home — Day Mode" width="100%" />

</div>

---

## Features

- **Paper & Ink Aesthetic**: Warm rice-paper texture (`#f6f1e6`), charcoal ink (`#1c1917`), and vermilion seals (`#b23a2c`), pairing handwritten Kai (`LXGW WenKai`) for questions with printed Song (`Noto Serif SC`) for replies.
- **Immersive Eastern Interactions**:
  - 8-panel folding-screen opening ritual (`ScreenOpening`) with a vermilion seal stamp.
  - Scroll-reactive 3D floating paper-envelope canvas powered by Three.js (`PaperScene`).
  - Scroll-bound ancient handscroll (`来鸿`) for browsing published letters by volume, with filtering, search, random pick, and desk reading modal.
- **Day / Clock / Night Themes & Motion Control**: Switch between **Day** (`日间`), **Auto-by-Clock** (`依时`, automatically transitions at 18:00 / 07:00), and **Night** (`夜间`), plus a dedicated **Motion Toggle** (`止风` / `动风`) respecting `prefers-reduced-motion`.
- **Private Receipt & Shareable Letter Cards**: Senders receive a private link (`/p/[id]`) gated by an anonymous visitor cookie to check pending letters; published letters get on-demand ISR pages (`/q/[id]`) with postmarks and shareable card export.
- **Recipient Workbench (`/admin`)**: Protected by GitHub OAuth with username allowlisting, status tabs (`pending` / `published` / `hidden`), quick reply phrases, and admin-only source traceability (IP, Vercel geo region, User-Agent, and same-source filtering) to combat spam.
- **Dynamic Per-Page CJK Font Subsetting**: Ships tiny pre-built UI font subsets while `/api/font/[id]/[family]` dynamically subsets rare CJK characters into immutable WOFF2 files at runtime using `subset-font` (HarfBuzz WASM).
- **Zero-Config Local Mode**: Runs out of the box without any database or OAuth setup — automatically falls back to `.data/db.json` with poetic sample letters and opens `/admin` in local dev mode.

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/home-day.png" alt="Home — Day Mode" />
      <p align="center"><strong>Home & Compose Stationery (Day Mode)</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/home-night.png" alt="Home — Night Mode" />
      <p align="center"><strong>Home & Compose Stationery (Night Mode)</strong></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/scroll-letters.png" alt="Handscroll Letters Stream" />
      <p align="center"><strong>Ancient Handscroll Letters Stream (来鸿)</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/letter-detail.png" alt="Single Letter Page" />
      <p align="center"><strong>Shareable Single Letter View (<code>/q/[id]</code>)</strong></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/screenshots/admin-workbench.png" alt="Admin Workbench" width="85%" />
      <p align="center"><strong>Recipient Workbench (<code>/admin</code>)</strong></p>
    </td>
  </tr>
</table>

---

## Quick Start (Deploy with Vercel)

The fastest way to host your own anonymous letterbox is on **Vercel** with **Neon Postgres**.

### Option A: One-Click Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fouyangyanhuo%2FQ-Asys&env=DATABASE_URL,AUTH_SECRET,IP_SALT,AUTH_GITHUB_ID,AUTH_GITHUB_SECRET,ALLOWED_GITHUB_LOGIN&envDescription=Database%2C%20session%20signing%2C%20IP%20hashing%2C%20and%20GitHub%20OAuth%20settings&project-name=chisu-qa&repository-name=chisu-qa)

### Option B: Step-by-Step Deployment

#### 1. Fork & Import into Vercel

1. Fork or clone [ouyangyanhuo/Q-Asys](https://github.com/ouyangyanhuo/Q-Asys) to your GitHub account.
2. Open the [Vercel Dashboard](https://vercel.com/new), click **Add New → Project**, and import your repository.
3. Keep the default **Next.js** framework preset. *(During `install`, `postinstall` automatically runs `scripts/fetch-fonts.mjs` to prepare the source fonts for runtime subsetting.)*

#### 2. Connect Neon Postgres & Initialize Schema

1. In your Vercel project, go to **Storage → Create Database → Neon (Serverless Postgres)** and connect it to the project. Vercel will automatically inject `DATABASE_URL`.
2. Open the **Neon Console → SQL Editor**, paste the entire contents of [`db/schema.sql`](./db/schema.sql), and execute it. This creates the `questions` and `rate_counters` tables along with required indexes and constraints.

#### 3. Create a GitHub OAuth App (for `/admin`)

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in the URLs using your Vercel domain (e.g. `https://your-site.vercel.app`):
   - **Homepage URL**: `https://your-domain.com`
   - **Authorization callback URL**: `https://your-domain.com/api/auth/github/callback`
3. Copy the generated **Client ID** and create a **Client Secret**.

#### 4. Configure Environment Variables in Vercel

In **Vercel Project → Settings → Environment Variables**, add the following variables:

| Variable | Required in Prod | Description |
| --- | :---: | --- |
| `DATABASE_URL` | Yes | Neon Postgres connection string (auto-injected if added via Vercel Storage). |
| `AUTH_SECRET` | Yes | Random string (32+ chars) for signing HS256 JWT admin sessions. Generate with `openssl rand -base64 32`. |
| `IP_SALT` | Yes | Random string used to hash visitor IPs for rate limiting. Rotating it resets existing rate-limit buckets. |
| `AUTH_GITHUB_ID` | Yes | GitHub OAuth App Client ID. |
| `AUTH_GITHUB_SECRET` | Yes | GitHub OAuth App Client Secret. |
| `ALLOWED_GITHUB_LOGIN` | Yes | Comma-separated GitHub usernames permitted to enter `/admin` (e.g. `alice,bob`). **Must not be empty in production** — an empty list denies all login attempts by design. |

#### 5. Redeploy & Verify

1. Trigger a **Redeploy** in Vercel so the new environment variables take effect.
2. Visit `https://your-domain.com` to test submitting a letter.
3. Visit `https://your-domain.com/admin` and sign in with your allowed GitHub account to reply and publish.

---

## Local Development

**Zero configuration required** — when `DATABASE_URL` is unset, the app automatically falls back to `.data/db.json` seeded with sample letters; when `AUTH_GITHUB_ID` is unset in dev mode, `/admin` can be accessed directly without signing in.

```bash
# 1. Clone the repository
git clone https://github.com/ouyangyanhuo/Q-Asys.git
cd Q-Asys

# 2. Install dependencies (uses Bun; npm / pnpm also work)
bun install

# 3. Start the development server
bun dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

To test with Neon Postgres or GitHub OAuth locally, copy `.env.example` to `.env.local` and fill in your credentials (set the GitHub OAuth callback URL to `http://localhost:3000/api/auth/github/callback`):

```bash
cp .env.example .env.local
```

### Available Scripts

| Command | Description |
| --- | --- |
| `bun dev` | Start Next.js development server |
| `bun run build` | Build production bundle |
| `bun start` | Start production server |
| `bun run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `node scripts/fetch-fonts.mjs` | Download source TTF fonts into `assets/fonts/` (runs automatically on `postinstall`) |

---

## Routes Overview

| Route | Rendering | Description |
| --- | --- | --- |
| `/` | ISR (60s) | Public letterbox: folding-screen opening, hero, compose card, and scroll-bound handscroll (`来鸿`) |
| `/q/[id]` | On-demand ISR (60s) | Public single-letter share page with postmark, stamp, resonance, and share card modal |
| `/p/[id]` | Dynamic | Private pending-letter view, visible only to the sender via anonymous visitor cookie |
| `/admin` | Dynamic | Recipient Workbench: inbox filtering, source tracing, reply editor, publish/hide controls |
| `/admin/login` | Dynamic | GitHub OAuth sign-in entry |
| `/api/font/[id]/[family]` | Node.js Function | Runtime per-letter WOFF2 font subsetting (`song` / `kai`) with immutable CDN caching |
| `/api/mine` | Dynamic | Returns the current visitor's own pending submissions via anonymous cookie |

---

## Architecture & Security

### Data Flow

- **Storage (`db/schema.sql`)**: Two tables — `questions` (`status`: `pending` | `published` | `hidden`) and `rate_counters` (atomic fixed-window counters).
- **Lifecycle**: Visitor submits a question → Server Action sanitizes input & checks rate limits → saved as `pending` → admin clicks **Reply & Publish** (`复而公之`) in `/admin` → transitions to `published` and triggers `revalidatePath("/")` for instant cache invalidation.
- **Privacy**: Public queries strictly omit IP addresses, hashes, and User-Agents. Admin-only source metadata (`ip_address`, `ip_region` from Vercel Edge headers, `user_agent`) is only queried behind `requireAdmin()` to help identify spam bursts.

### Input Sanitization (`src/lib/sanitize.ts`)

1. **Pre-regex Length Guard**: Rejects oversized payloads (`> maxLength × 20`) upfront to prevent catastrophic regex backtracking.
2. **Unicode Normalization**: Applies NFC normalization, normalizes newlines, and strips zero-width characters (`U+200B–200F`), soft hyphens, bidi overrides (`U+202A–202E`), and control characters.
3. **Fail-Closed Dangerous Content Detection**: Rejects dangerous HTML tags (`<script>`, `<iframe>`, `<svg>`, etc.), inline `on*=` event handlers, `javascript:` / `data:text/html` URIs, and high-confidence SQL injection patterns outright instead of silently mutating them.
4. **Plain Formatting Stripping**: Strips benign pasted tags (e.g. `<b>`) while rejecting malformed residual markup, and collapses character-spam flooding.
5. **Parameterized Queries**: Every Neon SQL query uses tagged-template parameter binding — zero string concatenation.

### Atomic Rate Limiting (`src/lib/rate-limit.ts`)

Because Vercel Serverless Functions run across ephemeral, concurrent instances, in-memory counters are unreliable. All counters live in Postgres (`rate_counters`) and increment atomically via a single `INSERT ... ON CONFLICT DO UPDATE SET hits = hits + 1 RETURNING hits`:

| Scope | Limit | Window | Purpose |
| --- | :---: | :---: | --- |
| Per source (`ip_hash`) | 3 | 60 seconds | Block rapid clicks & automated probing |
| Per source (`ip_hash`) | 5 | 1 hour | Prevent single-source spam |
| Site-wide (`global:1h`) | 50 | 1 hour | Protect database from distributed IP floods |

Per-IP checks execute before incrementing the global quota so a single attacker cannot exhaust site-wide capacity. If the counter table is temporarily unreachable, rate limiting fails open with an error log to keep the letterbox available.

---

## Project Structure

```text
.
├── db/
│   └── schema.sql               # Postgres schema (questions & rate_counters)
├── docs/
│   └── screenshots/             # README preview screenshots
├── public/
│   ├── fonts/                   # Pre-built static UI font subsets (WOFF2)
│   └── screen/                  # Folding-screen artwork (byobu.webp)
├── scripts/
│   ├── fetch-fonts.mjs          # Fetches NotoSerifSC & LXGWWenKaiScreen on postinstall
│   ├── collect-ui-chars.mjs     # Collects static UI characters for font subsetting
│   └── subset-fonts.py          # Offline UI font subsetting helper
├── src/
│   ├── app/                     # Next.js App Router pages & API routes
│   │   ├── admin/               # Recipient Workbench & GitHub login
│   │   ├── api/                 # GitHub OAuth, runtime font subsetting, /api/mine
│   │   ├── p/[id]/              # Private pending-letter receipt page
│   │   └── q/[id]/              # Public shareable single-letter page
│   ├── components/              # UI, Three.js paper scene, folding screen, handscroll
│   └── lib/                     # Actions, auth, rate-limit, sanitize, store (Neon & local)
├── next.config.ts               # Output tracing for runtime font assets
├── vercel.json                  # Immutable cache headers for /fonts/*
└── .env.example                 # Environment variable template
```
