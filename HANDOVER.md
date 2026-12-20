# MYMUN Admin — Handover

Everything you need to deploy, operate and demonstrate the Secretariat portal.

## 1. Scope

The portal consolidates eight departmental workbooks + the Secretariat master workbook into a single leadership surface. It is strictly read-only against Google Drive and never writes back. It serves `admin.malaysiayouthmun.com` as a separate Vercel project, isolated from the public conference website.

See `README.md` for architecture and local setup. This document covers: production deploy, security posture, accessibility, screenshots, and the pre-flight checklist.

## 2. Pre-deployment checklist

Confirm each item with the SG/DSG before switching DNS.

- [ ] Workbooks: all nine files registered via `/settings/sources`, all show "Healthy"
- [ ] Service account email is shared on every workbook as **Viewer** (not Editor)
- [ ] Gate password is set to a value in the SG/DSG password manager
- [ ] Supabase project is in `ap-southeast-1` (Singapore) — lowest latency for MY users
- [ ] Supabase service-role key is set in Vercel project env vars (server-only)
- [ ] Supabase anon key is set (safe for client; RLS enforced)
- [ ] `GOOGLE_SERVICE_ACCOUNT_KEY_B64` is set in Vercel
- [ ] `MYMUN_GATE_PASSWORD_HASH` and `MYMUN_GATE_SESSION_SECRET` are set
- [ ] Gate login works end-to-end on the deployed URL
- [ ] One manual "Sync everything" completes successfully in production
- [ ] At least one weekly briefing has been generated and reviewed
- [ ] If AI narrative is desired, `AI_PROVIDER` + key is set; otherwise leave unset
- [ ] `npm run audit:a11y` returns green locally
- [ ] `npm test` returns green locally (115+ tests)
- [ ] `npm run build` completes without errors

## 3. Deployment to Vercel

**Do not deploy without SG/DSG approval.**

1. Create a new Vercel project pointing at this repository. Treat it as independent from the public website project — separate DNS, separate env vars, separate cookie scope.
2. Add the custom domain `admin.malaysiayouthmun.com`. Vercel will prompt for the required DNS record (usually a CNAME to `cname.vercel-dns.com`).
3. In **Project Settings → Environment Variables**, add every variable listed in `.env.example`. Mark `MYMUN_GATE_PASSWORD_HASH`, `MYMUN_GATE_SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `MYMUN_SCHEDULED_SYNC_SECRET`, and `GOOGLE_SERVICE_ACCOUNT_KEY_B64` as **Server** scope only.
4. Deploy. Visit the preview URL and confirm the entrance renders, the gate accepts the password, and `/dashboard` lists the registered sources.
5. Promote to production. Verify the production URL behaves identically.

DNS propagation can take minutes to hours. The gate cookie is host-only; promote only when the custom domain resolves.

## 4. Security posture

- **Password gate**: Argon2id (memory 19 MiB, time cost 2), verified via `@node-rs/argon2`. The plaintext is never written to env, source, URL, logs, or browser code. A misconfigured hash returns HTTP 503, never a false 401.
- **Session cookie**: iron-session, HttpOnly, SameSite=Lax, Secure in production, host-only (no `domain`), 12-hour TTL. Signed with `MYMUN_GATE_SESSION_SECRET` (32+ hex bytes).
- **Rate limit**: Supabase-backed sliding window, 5 attempts per IP per 15 min, 10-min cooldown after hitting the cap. Falls back to in-memory limiting if Supabase is unavailable (dev only).
- **CSP**: `script-src 'self' 'unsafe-inline'` in production (with `'unsafe-eval'` added in dev for HMR only); strict `frame-ancestors 'none'`; HSTS preloaded.
- **Supabase RLS**: every sensitive table has RLS enabled with no policies → deny-by-default for `anon` and `authenticated`. The application accesses tables only via the service role in server routes.
- **Drive API**: dedicated service account, scopes = `drive.readonly` + `spreadsheets.readonly`. The account has no project roles; access is exclusively via workbook-level sharing.
- **XLSX parsing**: SheetJS with `cellFormula: false` and `cellStyles: false`. Formulas and macros are never evaluated server-side. `.xlsm` is accepted because we only read raw cell values, but every sync of a macro workbook records a `macro_enabled_workbook` warning in `data_issues` for audit.
- **AI payload**: if enabled, only deterministic metrics + anonymised dept IDs + task IDs are sent to the provider. Raw cell text, participant data and secrets never leave the server.

## 5. Accessibility

Run the contrast audit:

```
npm run audit:a11y
```

All text-colour pairs used in the UI pass WCAG AA (4.5:1 for normal text, 3.0:1 for UI/large). The script enforces the policy:

- `--color-warning` (#7A5C27) is the darker variant used for warning **text**; `--color-antique` remains for borders/pattern accents (where 3:1 is sufficient).
- `gold` on `ivory` is explicitly banned by the brand guide (p.09) and only appears informationally in the audit output.

Other a11y guarantees:

- Every interactive element is a semantic `<button>`, `<a>`, or labelled `<input>` — no clickable `<div>`s.
- Focus states: 2px gold outline, 3px offset, visible on keyboard focus.
- Reduced-motion: all animations collapse to 0.01ms under `prefers-reduced-motion: reduce`.
- Screen reader: `aria-busy`, `aria-live`, `aria-pressed`, `aria-invalid` are used on dynamic widgets. Tables have `<thead>` with semantic headers.
- Mobile keyboard: password input uses `font-size: 16px` to prevent iOS zoom-in; `Escape` closes the mobile drawer.

## 6. Design system reference

Brand tokens live in two places that must stay in sync:

- `lib/tokens.ts` — the TS source of truth
- `app/globals.css` — CSS variables consumed by Tailwind v4

Typography stack (brief p.05):

- Display / wordmark: Optima (bundled as `public/brand/fonts/*.ttf`)
- Body: Avenir Next → Inter → system
- Labels: Montserrat
- Ceremonial: Cormorant Garamond

Songket motifs are rendered as inline SVG in `components/brand/{PucukRebung,BungaTabur}.tsx`. The guide reserves patterns for edges/tonal fields only — never behind body copy.

## 7. Screenshots for handover

To reproduce the demo screenshots cited in brief §9:

1. Run `npm run dev`, sign in through the gate.
2. Visit each primary route at **1440 × 900** (desktop) and **375 × 812** (iPhone portrait):
   - `/` (entrance, logged out)
   - `/dashboard`
   - `/departments`
   - `/departments/ACD`
   - `/secretariat`
   - `/reports`, `/reports/<id>` (after generating one)
   - `/settings/sources`
   - `/settings/evaluation`
   - `/data-issues`
3. In Chrome DevTools: Toggle device toolbar → screenshot full page.
4. Compare side-by-side with `MYMUN_Visual_Identity_Guidelines (1).pdf` pp. 04 (palette), 05 (type), 07 (pattern usage), 09 (digital), 10 (print).

Expected visual outcomes:

- Navy sidebar, ivory canvas, gold used sparingly (brief's 60/20/15/5 distribution).
- Pucuk Rebung edge band on the entrance page only; nowhere else, matching "use sparingly" guidance.
- Optima wordmark at `0.15em` tracking.
- No gold small text on light surfaces anywhere.

## 8. Operating the portal

Day-to-day actions and where they live:

| Action | Where |
|---|---|
| Register a new workbook | `/settings/sources` → paste URL → Register |
| Sync one source | `/settings/sources` → Sync now on that row |
| Sync all sources | `/settings/sources` → Sync everything (page header) |
| See per-dept health | `/dashboard` or `/departments` |
| Drill into tasks + Gantt | `/departments/[id]` |
| SG/DSG registers | `/secretariat` |
| Adjust readiness weights | `/settings/evaluation` (change is versioned) |
| Generate weekly briefing | `/reports` → Generate this week's briefing |
| Print / export briefing | `/reports/[id]` → Print or Download CSV |
| Copy Department Overview TSV | `/dashboard` → Copy Overview TSV |
| Inspect data issues | `/data-issues` or per-dept bottom section |

## 9. Deferred features (explicitly out of scope)

These were in the original brief but deliberately deferred per leadership decision:

- Per-user Supabase Auth and role-based scoping (gate password is the sole authorisation)

Scheduled sync and daily snapshots were reinstated after the initial delivery. See §12 and §13.

## 12. Scheduled sync

`vercel.json` configures a daily cron (`0 1 * * *` — 01:00 UTC = 09:00 Asia/Kuala_Lumpur) that calls `/api/sync/scheduled`. Vercel sends the `Authorization: Bearer <value>` header where `<value>` comes from the Vercel project env var `CRON_SECRET`. The handler compares that token (constant-time) against `MYMUN_SCHEDULED_SYNC_SECRET`.

**Vercel plan note:** the Hobby plan only permits daily cron. If you upgrade to Pro and want more frequent syncs, edit `vercel.json` (e.g. `7 * * * *` for hourly) and redeploy. The `/settings/sources` "Sync everything" button always works regardless of plan — cron is just a convenience.

**Configure for production:**

1. Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. In Vercel project settings add **both** `MYMUN_SCHEDULED_SYNC_SECRET` and `CRON_SECRET` with the same value, server-only scope.
3. Deploy. Vercel's Cron tab will show the schedule.
4. Trigger manually to test: `curl -H "Authorization: Bearer $SECRET" https://admin.malaysiayouthmun.com/api/sync/scheduled`
5. Verify the run appears at `/settings/sources/sync-log`.

The handler is safe to call multiple times — runs are serial per source, and any run will overwrite the last-sync state atomically.

## 13. Daily snapshots + history chart

Every successful sync writes rows to `task_snapshots` keyed by `(snapshot_date, source_department_id, task_id)`. Multiple syncs on the same day converge (upsert). The dashboard's sparkline reads from this table and plots conference-wide schedule attainment over the last 60 snapshot dates.

Snapshots accumulate indefinitely. If the table grows unwieldy, prune old rows directly in Supabase — the sparkline only reads the most recent 60 dates.

## 10. Quick diagnostic recipes

- **Stale CSS / blank UI after a route change in dev**: `rm -rf .next && npm run dev`.
- **Gate rejects correct password**: `npm run setup:gate-password` and replace both env vars. The hash is base64 to survive dotenv-expand.
- **Workbook says Schema drift**: open the briefing page — error includes which cell / label mismatched. Common cause: a label was edited in the Configuration tab.
- **Access denied on sync**: confirm the service account email at `/settings/sources` is shared on the workbook as Viewer.
- **AI narrative missing but AI_PROVIDER set**: check `AI_PROVIDER`, the matching `*_API_KEY`, and the dev server logs for `[ai]` lines. The briefing still generates deterministically regardless.

## 11. What to hand to the next maintainer

- Repository URL + access
- Vercel project link (admin only)
- Supabase project link
- GCP project link + service account email
- `.env.local` layout — refer them to `.env.example`
- This document + `README.md`
- The MYMUN brand guide PDF
