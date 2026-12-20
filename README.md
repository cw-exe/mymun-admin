# MYMUN Secretariat Management System

Private leadership dashboard for the Malaysia Youth MUN Conference. Deployed at
`admin.malaysiayouthmun.com` (separate project from the public website).

**Status:** Phase 1 scaffold — password entrance, dashboard shell, Supabase
schema, pure parsers for the Sheets data contract. Live Drive sync, metrics,
Gantt and reports arrive in later phases.

## Local setup

Requires Node ≥ 20.11 and npm.

```bash
# 1. Install dependencies.
npm install

# 2. Generate the gate password hash + session secret.
#    (Prompts twice with hidden input; never writes plaintext.)
npm run setup:gate-password

# 3. Copy the two lines it prints into .env.local, then fill in Supabase keys.
cp .env.example .env.local
# edit .env.local — see "Environment" below

# 4. Apply the database migrations.
#    Install the Supabase CLI once: https://supabase.com/docs/guides/cli
supabase link --project-ref <your-project-ref>
npm run db:migrate

# 5. Run.
npm run dev
```

Open http://localhost:3000. The entrance page will reject attempts until the
hash is configured.

## Environment

See `.env.example` for the complete list. All secrets must be set server-side
(Vercel project settings for production, `.env.local` for development).

| Variable | Scope | Purpose |
|---|---|---|
| `MYMUN_GATE_PASSWORD_HASH` | server | Argon2id hash of the shared Secretariat password |
| `MYMUN_GATE_SESSION_SECRET` | server | 32+ byte secret for iron-session cookie encryption |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Anon public key (RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | server | Service role key — bypasses RLS, server only |
| `NEXT_PUBLIC_PUBLIC_SITE_URL` | public | Link shown on entrance page |
| `MYMUN_SCHEDULED_SYNC_SECRET` | server | Bearer token for the scheduled sync endpoint |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start Next.js dev server on port 3000 |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Run Vitest unit tests once |
| `npm run test:watch` | Watch mode |
| `npm run setup:gate-password` | Interactive Argon2id hash generator |
| `npm run db:migrate` | Apply Supabase migrations |
| `npm run db:reset` | Reset local Supabase DB (destructive) |

## Project layout

```
app/                # Next.js App Router routes
  page.tsx          # / — public entrance (password page)
  dashboard/        # Protected routes (gate + auth required)
  api/gate/         # POST /api/gate verify, /logout
components/
  brand/            # Emblem, Wordmark, songket motifs
  gate/             # Entrance form
lib/
  dates/            # Asia/Kuala_Lumpur calendar + Sheets serial helpers
  parsers/          # Pure parsers for Configuration, tasks, weekly reports
  gate/             # Argon2id verify, iron-session, Supabase rate limit
  constants/        # Department registry, Sheets data contract, timezone
  tokens.ts         # Design tokens — single source of truth for colour/type
supabase/
  config.toml       # Supabase CLI project config
  migrations/       # DDL migrations
scripts/
  setup-gate-password.ts
tests/
  parsers/, dates/, gate/, fixtures/
```

## Testing

Pure parser + date helpers have unit tests under `tests/`. No credentials
required — all tests use isolated synthetic fixtures. Google Sheets access,
AI adapters and live sync are deliberately not covered yet (phase 3+).

```bash
npm test
```

## Google Drive setup — service account for read-only sync

The portal reads the nine registered workbooks via a Google service account.
Set this up once; after that, each workbook just needs to be shared with the
account as Viewer.

### 1. Create a GCP project (if you don't have one)

- Go to https://console.cloud.google.com
- Create a new project named `mymun-admin`
- Ensure billing is enabled (free tier is fine; Drive API calls are free within quota)

### 2. Enable the APIs

Under **APIs & Services → Library**, enable:

- **Google Drive API**
- **Google Sheets API** (needed for the native-Sheets adapter in Phase 3)

### 3. Create the service account

- **IAM & Admin → Service Accounts → Create Service Account**
- Name: `mymun-sync`
- **Service account roles**: leave blank — we do not grant any project role.
  Access is controlled by sharing each workbook with the service account.
- Click **Done**, then open the account, go to **Keys → Add Key → Create new key → JSON**
- A JSON file downloads — treat it as a secret. Never commit.

### 4. Encode the key for the env var

```bash
base64 -i ~/Downloads/mymun-sync-xxxxx.json | pbcopy
```

Paste the result as `GOOGLE_SERVICE_ACCOUNT_KEY_B64=…` in `.env.local` (and in Vercel for production).

Delete the downloaded JSON after encoding it.

### 5. Share each workbook

- Note the service account email: `mymun-sync@<project-id>.iam.gserviceaccount.com`
- Open each of the nine registered workbooks in Google Drive
- Click **Share**, paste the service account email, role **Viewer**, uncheck "Notify people", click **Share**

The portal displays this email at **Settings → Sources** for reference.

### 6. Register sources in the portal

- Go to **Settings → Sources**
- For each department, paste the workbook URL or Drive file ID
- Click **Register** — the portal verifies access and MIME type, then saves
- Click **Enable** to turn the source on
- Click **Sync now** for the first manual pull

## Deployment handover

1. **Supabase**: create project in `ap-southeast-1` (Singapore). Apply migrations via `supabase db push`.
2. **Vercel**: create a project pointing at this repo. Set env vars in project settings.
   - Add the production domain `admin.malaysiayouthmun.com`.
   - Keep this project **separate** from the public website project.
3. **DNS**: point `admin.malaysiayouthmun.com` at Vercel (CNAME `cname.vercel-dns.com`).
4. **Gate password**: run `npm run setup:gate-password` locally, then paste the
   resulting `MYMUN_GATE_PASSWORD_HASH` and `MYMUN_GATE_SESSION_SECRET` into
   Vercel env vars. Never paste the plaintext into Vercel or any log.
5. **Google service account** (Phase 3): create a dedicated Viewer service
   account, share only the eight registered workbooks and SEC with it as
   Viewer. Store the key as `GOOGLE_SERVICE_ACCOUNT_KEY_B64`.
6. Do not deploy to production until SG/DSG confirm sources, weights and
   AI data-sharing preference.

## Brand & design

Visual tokens trace to the MYMUN Visual Identity & Design Language guide:

- Palette (p.04) in `lib/tokens.ts` and `app/globals.css` as design tokens.
- Typography stack (p.05): Optima → Avenir Next → Montserrat → Cormorant Garamond.
- Songket motifs (p.06–07): Pucuk Rebung edge band on the entrance page;
  Bunga Tabur reserved for tonal fields; Bunga Pecah Lapan reserved for
  ceremonial panels. Never behind body copy.
- Emblem (p.03): approved artwork in `public/brand/logo/`. Do not redraw,
  stretch or recolour.

## Security

- Gate password: Argon2id (memory cost 19 MiB, time cost 2), verified via
  `@node-rs/argon2`. Fails closed if the hash env var is unset.
- Session cookie: iron-session, HttpOnly, SameSite=Lax, Secure in production,
  host-only (no `domain`), 12-hour TTL.
- Rate limit: Supabase-backed sliding window (5 attempts / 15 min, 10 min
  cooldown), with in-memory fallback for local dev.
- Row Level Security: all sensitive Supabase tables are `enable row level
  security`; the application uses the service role in server routes only.
- CSP, HSTS, X-Frame-Options, Referrer-Policy and Permissions-Policy set
  globally in `next.config.mjs`.
- No raw Sheet cell is executed, rendered as HTML, or sent to AI without
  sanitisation (the Sheets integration in Phase 3 will enforce this).
