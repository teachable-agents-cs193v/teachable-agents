# Security audit

**Date:** 2026-11-19
**Scope:** `main` at `517b7e0` (after #50, "Encrypt teaching sessions at rest"), plus the open AI learner PR **#42** at `71bf99a`, reviewed before it merges.
**Written by:** Claude Code (an AI assistant), at Anahi's request, for Checkpoint 2. Reviewed by the team in the PR that added this file.
**Status updated:** 2026-12-03, against `main` at `8d99905`. Each finding below is kept as audited, with a **Status** line saying where it stands now.

> **Note (2026-11-30):** Pip has since moved from Groq to Anthropic's API (Claude Haiku 5.5, `src/lib/learner/teachable/claude.ts`), with an estimated-spend cap (`LLM_MAX_SPEND_USD`). The findings below describe the code as audited on 2026-11-19; see the notes under findings 2 and 7.

Findings marked **[#42]** were in #42's code, which was unmerged at the time of the audit; #42 merged on 2026-11-19. Their file and line references are to #42's branch as audited, and other references are to `main` at `517b7e0`, so some line numbers have since moved.

## Summary

| # | Severity | Finding | Where | Status (2026-12-03) |
|---|---|---|---|---|
| 1 | High | Account data (name, email, session tokens) is stored as plaintext | `db/migrations/0001_auth.sql` | **Exception documented** in ENCRYPTION.md (#69); #54 closed |
| 2 | High **[#42]** | No per-user limit on AI learner turns | `src/app/api/sessions/[id]/turn/route.ts` | **Fixed** by #80 (#55) |
| 3 | Medium | No security headers | `next.config.ts` | **Fixed** by #83 (#56); full CSP deferred (#84, closed as out of scope for this quarter) |
| 4 | Medium **[#42]** | Answer keys and `llm.ts` aren't marked `server-only` | `src/lib/learner/teachable/` | **Open** (#57); now also `claude.ts` |
| 5 | Medium | The browser can rewrite the whole transcript and reopen sessions | `src/lib/persistence/server.ts` | **Fixed** by #42 |
| 6 | Low | No rate limit on `/api/sessions` | `src/app/api/sessions/` | **Fixed** by #79 (#58) |
| 7 | Medium (privacy) **[#42]** | Student messages go to the AI provider (Groq when audited, now Anthropic); retention not verified | `src/lib/learner/teachable/claude.ts` | **Terms checked** for Anthropic (2026-11-30); Zero Data Retention off; #59 closed (no longer applies after #81) |
| 8 | Low | Production deploy of encryption not verified | Vercel, Neon | **Verified**; #60 closed |
| 9 | Low | Key checked lazily; one bad row hides the whole list | `fieldEncryption.ts`, `server.ts` | **Fixed** by #83 (#53) and #63 (#52); follow-ups deferred (#92, closed as out of scope for this quarter) |
| 10 | Low | `npm audit` issues in development tools | `package-lock.json` | **Partly**: the critical one is fixed in #93 (open); 7 moderate deferred (#61) |
| 11 | Info | GitHub Actions pinned to tags, not commit hashes | `.github/workflows/ci.yml` | **Fixed** by #82 |
| 12 | Info **[#42]** | New environment variables, including browser-visible flags | `.env.example` | Note only; list grew with #81 |

Severity is judged for this app: a student-facing teaching tool with open signup, a shared free-tier model quota and no real users yet.

## Findings

### 1. Account data is stored as plaintext (High)

- **Where:** `db/migrations/0001_auth.sql:1` (`users`: `name`, `email`) and `:3` (`auth_session`: `token`). Described in `docs/AUTH.md:126-127`.
- **Why it matters:** Checkpoint 2 requires all user information to be stored encrypted. Teaching-session content is encrypted per user and field (#47, #50), but each student's name and email are plaintext. Better Auth also stores session tokens as plain text, so anyone who can read the database could act as a logged-in student until the session expires.
- **Suggested fix:** decide as a team.
  - **Either** encrypt name and email. Login looks accounts up by email, so it needs a keyed hash of the lowercased email as the lookup column, plus an encrypted copy for display.
  - **Or** document the exception and why in ENCRYPTION.md: Neon's encryption at rest, database access limited to the database owner, TLS in transit, and session expiry. Logout already deletes the session row.
- **Tracked in:** #54.
- **Status (2026-12-03):** **exception documented.** ENCRYPTION.md explains why name, email and session tokens aren't encrypted at the application level, and what protects them instead (#69). #54 is closed; reopen it if the team encrypts account data later.

### 2. No per-user limit on AI learner turns (High) [#42]

- **Where:** `src/app/api/sessions/[id]/turn/route.ts:33` (`POST`), which calls `runServerTurn` at line 44. The only limits are per call: messages are capped at 1,500 characters (`src/lib/persistence/validate.ts:44`, `MAX_TURN_TEXT`) and each model call has a token cap.
- **Why it matters:** each turn makes three model calls (note-taker, assessor, reply). Signup is open, so one account or a script can use up the shared Groq daily quota, after which every student sees "Pip is at capacity". On a paid key, spending would have no cap.
- **Suggested fix:**
  - A per-user limit on turns per minute, and a daily cap per user, with counts stored in Postgres. Vercel runs many short-lived instances, so in-memory counts aren't shared (`docs/AUTH.md:162`).
  - Possibly a maximum number of turns per session.
  - A friendly 429 using the existing capacity message (`src/lib/learner/capacity.ts`).
  - Document the limits in COST-CONTROLS.md.
- **Fix:** a per-user turn limit of 8 a minute, 60 an hour and 150 a day (`ai_turn` in `src/lib/rateLimit.ts`), counted in Postgres with the same limiter as finding 6. It's checked before the session is loaded, so a refused turn saves nothing and calls no model, and it answers a friendly 429 with `Retry-After`. There's no separate per-session cap; the daily cap bounds a session too.
- **Tracked in:** #55.
- **Note (2026-11-30):** on Anthropic there is no shared free daily quota; the risk is now spend. `claude.ts` stops calling once estimated spend passes `LLM_MAX_SPEND_USD`, but on Vercel that total is per instance (the ledger file doesn't persist), so the Claude Console spend limit is the real cap.
- **Status (2026-12-03):** **fixed** by #80 (merged 2026-11-28): the per-user turn limit described under **Fix** is on `main`. Together with the Claude Console spend limit, it bounds both one user and the whole app.

### 3. No security headers (Medium)

- **Where:** `next.config.ts:3` defines no `headers()`, and there's no middleware or proxy.
- **Why it matters:**
  - There's no `Content-Security-Policy`, so any injected script would run unrestricted.
  - There's no `frame-ancestors` or `X-Frame-Options`, so the login and teaching pages can be embedded in another site (clickjacking).
  - `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` are also missing.
- **Suggested fix:** add a `headers()` block in `next.config.ts`:
  - Start with `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin` and a restrictive `Permissions-Policy`.
  - Then add a stricter CSP (`default-src 'self'` plus what Next needs), tested in development and against a production build.
- **Tracked in:** #56.
- **Status (2026-12-03):** **fixed** by #83: every route now sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` (`next.config.ts`). A full CSP was deferred: #84 is closed as out of scope for this quarter.

### 4. Answer keys and `llm.ts` aren't marked `server-only` (Medium) [#42]

- **Where:** in `src/lib/learner/teachable/`, `packs/index.ts` and the other `packs/*` files (the hidden answer keys), `llm.ts` (which reads `LLM_API_KEY`), `pipeline.ts`, `prompts.ts` and `assessorBoundary.ts` have no `import "server-only"`. `server.ts` and `turnService.ts` already have it.
- **Why it matters:** no client component imports these today. The one client file that touches `llm.ts` uses a type-only import. But nothing stops a future client import, and if one happened, the answer keys would ship to the browser with no error. The API key itself wouldn't, because Next only puts `NEXT_PUBLIC_` variables into browser code.
- **Suggested fix:** add `import "server-only";` to at least `packs/index.ts` and `llm.ts`, so a client import fails the build, matching `auth.ts`, `db/pool.ts` and `persistence/server.ts`.
- **Tracked in:** #57.
- **Status (2026-12-03):** **open.** None of these files has the marker yet, and #81 added `claude.ts` (which reads `ANTHROPIC_API_KEY`) without one too. Still no client component imports any of them.

### 5. The browser can rewrite the whole transcript (Medium on main, fixed in #42)

- **Where:** `src/app/api/sessions/[id]/route.ts:23` (`PUT`), `src/lib/persistence/validate.ts:60` (`parseSessionUpdate`) and `src/lib/persistence/server.ts:122`, which sets `status`, `messages` and the rest from the request body.
- **Why it matters:** a student can replace their own transcript, including Pip's messages, and set a completed session back to `in_progress`. It only affects their own data, but it undermines the integrity of the evaluation data, and of what the AI learner is told was said.
- **Fix:** #42 moves transcript writes to the server-side turn route. There, `PUT` only sets `status`, `endedAt` and `reflection`, and a completed session can't be reopened. No separate issue.
- **Status (2026-12-03):** **fixed** on `main` since #42 merged (2026-11-19): `parseSessionUpdate` in `src/lib/persistence/validate.ts` ignores the transcript fields.

### 6. No rate limit on `/api/sessions` (Low)

- **Where:** `src/app/api/sessions/route.ts:24` (`POST`, create) and `src/app/api/sessions/[id]/route.ts:23` (`PUT`, update).
- **Why it matters:** a logged-in user can create sessions and send updates without any limit, which can fill the database. Each request is size-limited (`MAX_BODY_BYTES` 1 MB at `validate.ts:11`, 1,000 messages at `:68`, 20,000 characters per text field at `:13`), but the number of requests isn't. Better Auth's limiter covers only `/api/auth/*`, in memory on each server instance (`docs/AUTH.md:162`).
- **Suggested fix:** a per-user limit using the same Postgres-backed limiter as finding 2.
- **Fix:** per-user limits on `POST` and `PUT`, counted in Postgres (`src/lib/rateLimit.ts`, `db/migrations/0005_rate_limits.sql`), answering a friendly 429 with `Retry-After`. The limiter is shared, so #55 can add a turn limit to it.
- **Tracked in:** #58, linked to #55.
- **Status (2026-12-03):** **fixed** by #79 (merged 2026-11-28): 30 session starts an hour and 100 a day, 120 saves an hour and 500 a day, per user. `0005_rate_limits.sql` is applied in production (confirmed in #60).

### 7. Student messages go to Groq; retention not verified (Medium, privacy) [#42]

- **Where:** `src/lib/learner/teachable/llm.ts:138` sends each turn to the provider's `/chat/completions` endpoint (Groq in production). Students are told about it in `AI-CONSENT.md`, on the `/ai-data` page (`src/app/(site)/(public)/ai-data/page.tsx`, content in `src/lib/aiData.ts`) and on the "Where your words go" card.
- **Why it matters:** student messages may include personal details, and they go to a third party. The notice should match Groq's actual retention and training terms. This audit didn't check those terms.
- **Suggested fix:** check how long Groq keeps API data, whether it trains on it, whether zero-retention can be turned on, and where data is processed. Then update `/ai-data`, `AI-CONSENT.md` and this file, with a link to Groq's policy and the date checked.
- **Tracked in:** #59.
- **Note (2026-11-30):** student messages now go to Anthropic's API, not Groq. Anthropic's terms were checked on 2026-11-30 and `/ai-data`, `src/lib/aiData.ts` and `AI-CONSENT.md` now describe them with links: no training on API inputs or outputs ([commercial terms](https://www.anthropic.com/legal/commercial-terms)), deletion within 30 days with longer retention only for flagged content or legal requirements ([retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)), and inference in any region unless US-only is requested ([data residency](https://platform.claude.com/docs/en/manage-claude/data-residency)). Zero Data Retention is not enabled.
- **Status (2026-12-03):** **terms checked** for the current provider, Anthropic (see the note above). Groq is no longer used. #59 is closed because it no longer applies: Pip moved to Anthropic in #81, and Anthropic's terms are covered in `AI-CONSENT.md`. Turning on Zero Data Retention, or asking for US-only processing, would be account settings, not code.

### 8. Production deploy of encryption not verified (Low)

- **Where:** Vercel environment variables and the production Neon database. Steps are in `docs/DEPLOY.md:36` ("Encrypting teaching sessions") and #50.
- **Why it matters:** if `ENCRYPTION_MASTER_KEY` is missing in a tier, or `0003_encrypt_teaching_sessions.sql` isn't applied, every save on that site fails. This can't be checked from the repo.
- **Suggested fix:**
  - Confirm the key is set in each Vercel tier, with a different value per tier and a backup kept outside the repo.
  - Confirm `0003` is applied, and `0004_learner_state.sql` once #42 merges.
  - Confirm a new production session's encrypted columns start with `v1:`.
- **Tracked in:** #60.
- **Status (2026-12-03):** **verified**; #60 is closed. A live check on 2026-12-01 showed signup, login, saving, ending and reopening sessions all working in production (so the encryption key and `BETTER_AUTH_SECRET` are set). `0003` and `0004` were applied on 2026-11-19 and `0005` was confirmed on 2026-12-02. The Preview item doesn't apply: the repo has no Vercel preview deployments.

### 9. Key checked lazily; one bad row hides the whole list (Low, already filed)

- **Where:** `src/lib/crypto/fieldEncryption.ts:83` (`masterKey()` runs on first use, not at startup) and `src/lib/persistence/server.ts:78` (`rows.map(this.toSession)`).
- **Why it matters:**
  - A misconfigured deploy starts normally and only fails when a student saves.
  - One row that can't be decrypted makes the dashboard and the session list fail for that student.
- **Tracked in:** #53 and #52, filed by Chase during the review of #50. No new issue.
- **Status (2026-12-03):** **fixed.**
  - #52, by #63: the session list skips a row that can't be decrypted instead of failing.
  - #53, by #83: in production, `src/instrumentation.ts` checks both `BETTER_AUTH_SECRET` and `ENCRYPTION_MASTER_KEY` once per server instance. On Vercel that's the first request to each new instance, not deploy time, so a misconfigured deploy still shows as healthy, but every request then answers 500 instead of only a student's save failing (#91).
  - Follow-ups from the #83 review, deferred until after the demo: trimming `BETTER_AUTH_SECRET` consistently, and an optional build-time check for production deploys on Vercel (#92, closed as out of scope for this quarter).

### 10. `npm audit`: 7 moderate issues in development tools (Low)

- **Where:** `package-lock.json`. The issue is `minimatch` (GHSA-g3hv-75wg-m249), pulled in by `typescript-eslint`. Production dependencies have **0** issues (`npm audit --omit=dev`).
- **Why it matters:** it only runs in lint, so the risk is low, but it's an easy cleanup.
- **Suggested fix:** `npm audit fix` (without `--force`), then `npm run check`.
- **Tracked in:** #61.
- **Status (2026-12-03):** **partly fixed.** `main` now reports 8 issues, all in development tools: the 7 moderate `minimatch` ones, plus 1 critical in `cross-spawn` (via `eslint`) that appeared after the audit. #93 (open) updates `cross-spawn` to 7.1.2, clearing the critical one. The 7 moderate ones need `typescript-eslint` 8.74, which requires `minimatch` 11 (a major bump), so they're deferred until after the demo (#61). Production dependencies still have 0.

### 11. GitHub Actions pinned to tags, not commit hashes (Info)

- **Where:** `.github/workflows/ci.yml:26`, `:27` and `:44` (`actions/checkout@v7`, `actions/setup-node@v7`).
- **Why it matters:** a tag can be moved to point at different code; a commit hash can't. Workflow permissions are already read-only (`contents: read`), which limits the damage.
- **Suggested fix:** pin each action to its full commit hash, with the version in a comment.
- **Tracked in:** #61.
- **Status (2026-12-03):** **fixed** by #82: both actions are pinned to full commit hashes (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0), with the version in a comment.

### 12. New environment variables, including browser-visible flags (Info) [#42]

- **Where:** `.env.example` on #42's branch adds `LLM_MODEL_ASSESSOR`, `LLM_MODEL_PIP` and `DEVICE_PIP_EXPERIMENT`, plus `NEXT_PUBLIC_DEVICE_PIP_EXPERIMENT` and `NEXT_PUBLIC_DEVICE_PIP_URL` (read in `src/lib/learner/device/onDevicePip.ts:19` and `:22`). The server-side switch is in `src/lib/learner/teachable/turnService.ts:36`.
- **Why it matters:** these are switches and model names, not secrets. The `NEXT_PUBLIC_` ones are visible in the browser by design. The on-device experiment must stay off for students.
- **Action:** add them to the SECRETS.md inventory, and **keep every `DEVICE_*` variable unset in Vercel**. Note only, no issue.
- **Status (2026-12-03):** #81 added more to `.env.example`: the secret `ANTHROPIC_API_KEY`, plus settings that aren't secrets: `LLM_MAX_SPEND_USD`, `LLM_SPEND_LEDGER`, and `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` for an optional OpenAI-compatible provider. `claude.ts` also reads `LLM_BAD_JSON_LOG`, a debug-only file path that should stay unset in production. SECRETS.md is human-written and is updated separately. Every `DEVICE_*` variable should still stay unset in Vercel.

## What already passes

- **Encryption of teaching sessions (#47, #50):**
  - AES-256-GCM with a fresh IV per value and a separate key per user and field, derived with HKDF from `ENCRYPTION_MASTER_KEY`.
  - The user ID and field name are bound in as additional authenticated data, so a value copied into another user's row or column fails to decrypt instead of returning data.
  - `src/lib/persistence/server.ts` encrypts on every write and decrypts on every read, always with the owner's user ID. The field names match `ENCRYPTED_FIELDS`.
  - The database rejects plaintext: every encrypted column must start with `v1:` (`db/migrations/0003_encrypt_teaching_sessions.sql`).
- **Pip's notebook (`learner_state`, from #42)** is encrypted the same way, as `text` with a `v1:` check (`db/migrations/0004_learner_state.sql`). Renumbering the migration to `0004` resolves the clash with `0003`.
- **Access control:**
  - Every API route calls `requireApiUser()` and goes through the owner-scoped store, so another user's session answers 404, exactly like a missing one. This includes #42's `turn`, `pip`, `progress`, `review` and `device-reply` routes.
  - Every app page calls `requireUser`, and the public pages (`/`, `/about`, `/topics`, `/login`, `/signup`, and `/ai-data` in #42) show no student data. `src/lib/auth/__tests__/routeGuard.test.ts` enforces this. (`/ai-data` is on `main` since #42.)
- **Cross-site requests and input limits:**
  - The session API requires `application/json` (`src/app/api/sessions/shared.ts:16`), and the login cookies are SameSite=Lax.
  - Request bodies are capped at 1 MB, with 1,000 messages and 20,000 characters per text field. Turn messages are capped at 1,500 characters (#42).
- **Rate limits (#79, #80):** per user, counted in Postgres so every Vercel instance sees the same counts: 8 messages to Pip a minute, 60 an hour and 150 a day; 30 session starts an hour and 100 a day; 120 saves an hour and 500 a day. A refused request answers a friendly 429 with `Retry-After`.
- **Security headers (#83):** `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every route.
- **Authentication:**
  - Better Auth email/password, with passwords hashed.
  - A signup password policy (zxcvbn strength plus a Pwned Passwords check that fails closed).
  - Better Auth's login rate limiting in production.
  - Sessions no longer store IP address or user agent (`src/lib/auth/auth.ts:70`, #48).
  - In production, `BETTER_AUTH_SECRET` is rejected if it's missing, shorter than 32 characters or still the `.env.example` placeholder, and `ENCRYPTION_MASTER_KEY` unless it's exactly 32 bytes of base64 (`src/lib/config/secrets.ts`). Since #83, `src/instrumentation.ts` checks both once per server instance; on Vercel that's the first request to each new instance (#91).
- **Secrets:** all secrets are server-only, and `.env.example` holds placeholders only. No `NEXT_PUBLIC_` variable holds a secret. A full-history gitleaks scan of every branch found nothing, and gitleaks also runs in CI and in pre-commit and pre-push hooks.
- **Errors and logging:**
  - Students only see friendly messages (`src/lib/errors.ts:20`, #49).
  - Server logs record error messages and session IDs, never transcript content, passwords or keys.
  - The encryption helper never logs, and its errors contain no plaintext.
- **AI safety design (#42):** a three-call turn in which the assessor's output is allowlisted in code before it reaches Pip's reply. Prompt-injection and behavior evals are included. See the documents below.
- **AI spend:** `claude.ts` stops calling once estimated spend passes `LLM_MAX_SPEND_USD` (#81), and the Claude Console spend limit caps the whole account. On Vercel the in-app total is per instance, so the Console limit is the real cap.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities.

## What this audit couldn't check from the repo

- **Production configuration:** whether the Vercel tiers have `ENCRYPTION_MASTER_KEY`, `BETTER_AUTH_SECRET` and `DATABASE_URL` set correctly, and whether the production database has every migration applied. *Since verified (#60): see finding 8.*
- **The AI provider's data handling:** retention, training use and data location (#59). *Since checked for Anthropic (2026-11-30): see finding 7.*
- **Neon:** encryption at rest, backups, and who has console access.
- **GitHub settings:** branch protection rules for `main`. *Since checked (2026-12-02): `main` is not protected (GitHub reports `protected=false`), there are no rulesets, and approvals are not required, so PRs can be merged, and commits pushed to `main`, without review.*
- **Runtime behavior on Vercel:** response headers added by the platform, and whether Better Auth's rate limiting is effective across instances.
- **Model behavior:** prompt-injection resistance depends on the models. That's covered by #42's evals, not by this audit.

## Related documents

All on `main`:

- [AI-SAFETY.md](AI-SAFETY.md): how the three-call turn resists prompt injection.
- [AI-CONSENT.md](AI-CONSENT.md): what students are told about where their words go.
- [AI-EVALS.md](AI-EVALS.md): the eval sets, including prompt injection, and results.
- [ENCRYPTION.md](ENCRYPTION.md): what's encrypted, how, and the account-data exception.
- [SECRETS.md](SECRETS.md): the secrets, how they're stored, and how each is rotated.
- [COST-CONTROLS.md](COST-CONTROLS.md): rate limits and spend caps.
- [docs/AUTH.md](docs/AUTH.md) (auth contract and known limitations) and [docs/DEPLOY.md](docs/DEPLOY.md) (deploy steps, including encryption).
