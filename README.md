# Teachable Agents · Pip

**The best way to learn is to teach.** Protégé is the student-facing frontend for our Stanford CS193V final project, *Teachable Agents and the Protégé Effect*. Instead of being tutored by an AI, the student teaches **Pip**, a curious AI learner who asks questions, makes plausible mistakes, and needs the student to explain concepts and correct misunderstandings.

Pip is an **AI learner**: three model calls per student message (a note-taker, an assessor that holds the hidden answer key, and Pip's reply, which sees only Pip's notebook), so Pip only knows what the student taught it. Without a model configured, a scripted demo learner answers instead. Teaching sessions are stored in PostgreSQL per user, with the transcript, reflection and Pip's notebook encrypted at rest. The AI learner is described in [docs/AI_LEARNER.md](docs/AI_LEARNER.md).

## Team

Four people, four areas. Each area has its own section under [Who did what](#who-did-what) below.

| Who | Area | In short |
|---|---|---|
| **Arielle Blumenfeld** | Frontend and UX | Every screen and component, the Pip character and design system, the student flow from landing to reflection, the first-login intro and Pip customization, the product and evaluation docs |
| **Chase West** | AI learner | Pip as an AI learner: the three-call pipeline, prompts, topic packs, the turn API, evaluation, Vercel deploys |
| **Betania Adane** | Persistence and database | PostgreSQL storage for sessions, per-user field encryption, migrations, rate limits |
| **Anahi Estrada** | Authentication | Better Auth signup/login/logout, protected pages and API routes, password policy and breach check, security headers |

## Running the app

Requirements: Node 24 (what CI and the deploy use; see #20) and npm.

```bash
npm install
sh .githooks/install.sh   # once per clone: turns on secret scanning (see below)
npm run dev
```

To try the whole app without setting up a database, `npm run dev:local` starts a throwaway PostgreSQL (it needs PostgreSQL installed) and `next dev` on 127.0.0.1; sign up with any email. Everything in it is deleted when it stops.

### One-time setup: secret scanning

**Everyone, please run this once in each clone of the repo** (each laptop or container):

```bash
sh .githooks/install.sh
```

It turns on two git hooks and downloads [gitleaks](https://github.com/gitleaks/gitleaks) into `.githooks/bin/`. That folder is gitignored. You should see `Hooks enabled` and `Installed 8.30.1`.

- **What the hooks do:** before each commit and each push, they check for passwords, API keys, database URLs with passwords, and `.env` files. If they find one, the commit or push is blocked and the file and line are shown. The secret value itself is never printed.
- **If you're blocked:** move the value into `.env.local` (gitignored) and read it with `process.env`. For placeholders, use something like `postgres://user:password@host/db`.
- **CI scans every PR as well,** so skipping this doesn't skip the check. It just means you find out after pushing instead of before.
- Please don't bypass the hooks with `--no-verify`. The push hook and CI will still catch the secret.

Open http://localhost:3000. To run the application, users need to create an account and configure the `DATABASE_URL` environment variable to connect to PostgreSQL (see [Running auth locally](#running-auth-locally)).

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Production build (also type-checks) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests (learner script, persistence, summaries) |
| `npm run test:e2e` | Playwright end-to-end test of the full student flow (starts its own dev server on port 3210) |
| `npm run test:e2e:auth` | Playwright tests for signup, login, logout and protected pages |
| `npm run test:e2e:learning` | Playwright tests of the AI learner's panels, with a local fake model (port 3220) |
| `npm run eval` | Live evaluation of the AI learner against the real models, judged by Claude (`eval/README.md`; spends real quota, not part of CI) |
| `npm run dev:local` | Dev server with a throwaway Postgres, for the on-device experiment (docs/AI_LEARNER.md) |
| `npm run check` | lint + typecheck + unit tests + build |

Playwright is pinned to the browser already installed in the course container. If you run the e2e tests elsewhere, run `npx playwright install chromium` once.

## Authentication

Students sign up with a name, email and password, then log in and out. The teaching pages and the session API require a login. For how to use auth in code, see [docs/AUTH.md](docs/AUTH.md).

**Try it live:** sign up at https://teachable-agents-omega.vercel.app/signup. Use a test password, not one you use anywhere else.

### Running auth locally

1. Install Node 24 and PostgreSQL.
2. Copy the env file with `cp .env.example .env.local`, then fill in:
   - `DATABASE_URL`: a Postgres database you control (local or a dev database, never production)
   - `BETTER_AUTH_SECRET`: generate one with `openssl rand -base64 32`
   - `BETTER_AUTH_URL`: `http://localhost:3000`
   - `ENCRYPTION_MASTER_KEY`: generate one with `openssl rand -base64 32` (sessions can't be saved without it)
   - Optional, for the AI learner: `ANTHROPIC_API_KEY`, `LLM_MODEL_ASSESSOR=claude-haiku-5-5`, `LLM_MODEL_PIP=claude-haiku-5-5` and `LLM_MAX_SPEND_USD` (optionally `LLM_SPEND_LEDGER`); see [docs/AI_LEARNER.md](docs/AI_LEARNER.md). Without them the scripted learner answers.
3. Create the tables, in order:
   ```
   psql "<your-database-url>" -1 -v ON_ERROR_STOP=1 -f db/migrations/0001_auth.sql
   psql "<your-database-url>" -1 -v ON_ERROR_STOP=1 -f db/migrations/0002_teaching_sessions.sql
   psql "<your-database-url>" -1 -v ON_ERROR_STOP=1 -f db/migrations/0003_encrypt_teaching_sessions.sql
   psql "<your-database-url>" -1 -v ON_ERROR_STOP=1 -f db/migrations/0004_learner_state.sql
   psql "<your-database-url>" -1 -v ON_ERROR_STOP=1 -f db/migrations/0005_rate_limits.sql
   ```
4. Run `npm install`, then `npm run dev`.

Without a `DATABASE_URL`, the app still runs, but everyone appears logged out.

### Tests

- `npm run check`: lint, type check, unit tests and build. This also runs in CI on every PR.
- Browser tests (Playwright). None run in CI, so run them locally before asking for review. Each needs PostgreSQL installed, starts a throwaway database (and a fake breach-check service and a fake model where needed), and never touches a real database:
  - `npm run test:e2e`: the student flow with the scripted learner, Home, the landing page, the first-login intro and Pip customization, and what happens when a save fails.
  - `npm run test:e2e:auth`: signup, login, logout and protected pages.
  - `npm run test:e2e:learning`: the AI learner's panels, answered by a local fake model.

### Before your first commit

Run the [one-time secret-scanning setup](#one-time-setup-secret-scanning) above if you haven't already.

### Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md). Production needs every variable in the table in [Part B, step 2](docs/DEPLOY.md#part-b-chase-vercel) set in Vercel. Never commit real values, and never prefix them with `NEXT_PUBLIC_`.

**Deploying this version:** apply the migrations in number order before deploying the code. `0004_learner_state.sql` (Pip's notebook, encrypted) goes after `0003_encrypt_teaching_sessions.sql`; `ENCRYPTION_MASTER_KEY` must already be set in Vercel. `0005_rate_limits.sql` (per-user limits on starting and saving sessions) only adds a table. The steps and smoke tests are in [docs/DEPLOY.md](docs/DEPLOY.md#pips-notebook-0004_learner_statesql). Leave the `DEVICE_*` experiment variables unset.

## The student flow

1. **Landing** (`/`): the pitch, how it works, why Pip is different, a labelled example exchange. `/about` describes the project and the target user; `/how-it-works` repeats the explainer for logged-in students, who are sent from `/` to Home.
2. **Signup, then the intro** (`/signup` → `/welcome`): a new account lands on a full-screen intro: meet Pip, a three-turn practice chat with a scripted Pip (nothing is saved or sent), **customize your Pip** (hair style, outfit colour, accessory), and a last step that says where your words go. It can be skipped on any step; Home offers it again until the first lesson. Logging in goes straight to Home.
3. **Home** (`/dashboard`): the first screen after every login: a **Start teaching** button and the **Lesson Library**, anything in progress, every lesson with what the student has done with it, and recent sessions. The signed-in menu also has **How it works**, **Your data and AI** and **Profile**.
4. **Lesson Library** (`/topics`): only **Derivatives** is offered right now, and it's the featured topic. The other five topics (probability, economics, biology, computer science, psychology) are hidden with `hidden: true` in `src/lib/topics.ts`: every list and picker uses `visibleTopics()`, `/learner/<hidden-id>` is a 404, and `POST /api/sessions` answers 404 for them. Their packs and scripts are kept, and existing sessions on them still open, can be reviewed and deleted. Remove the flag to offer a topic again. Subject filters show only when more than one subject has a topic.
5. **Meet your learner** (`/learner/[topicId]`): Pip introduces its confusion, three teaching tips, an optional *pre-session explanation* the student writes before teaching, and one button, **Start teaching Pip**, which starts the session (or resumes an in-progress one for that topic), with a line linking to the full "where your words go" explanation at `/ai-data` (public, and "Your data and AI" in the signed-in menu).
6. **Teaching workspace** (`/teach/[sessionId]`): the conversation. Each student message goes to `POST /api/sessions/[id]/turn`, which saves it, runs the three model calls and saves Pip's reply; the browser never writes the transcript. Beside the chat: **What Pip believes** (updated each turn, new beliefs highlighted), Pip's starting misconceptions once voiced and the wrong ideas the student taught, flags when the latest message voiced or taught a wrong idea (never the right answer), and a progress strip with one dot per message. A line under the message box says where messages go. Errors are friendly and offer a retry that never sends a message twice; when the provider is rate limited or out of quota, Pip says it's at capacity and roughly when to try again. Enter sends, Shift+Enter adds a newline, and the session survives a page refresh. **End Session** asks for confirmation.
7. **Reflection** (`/reflect/[sessionId]`): observed counts (messages, duration), the end-of-session review for the AI learner (which misconceptions the student corrected, what they taught and whether it was right, message by message), the student's pre-session explanation, and a self-assessment form. Nothing is scored. For the scripted learner, the review is replaced by the concepts and misconceptions from Pip's script.
8. **Past sessions** (`/sessions`, `/sessions/[sessionId]`): in-progress and completed sessions, an empty state, a read-only review of each transcript with its reflection, and **Delete** on every session. Home and `/profile` show the same data; the profile also shows the student's Pip beside their name, with the customizer to change it.

Pip's look is saved on the account, in Better Auth's existing `users.image` column, as a token `pip:hair=…;outfit=…;accessory=…` (`src/lib/pipLook.ts`), through the auth client's `updateUser`. There is no separate table. A saved look also means the student has been through the intro. A `PipLookProvider` in the root layout feeds it to every `LearnerAvatar`, so each drawing of Pip is the student's own.

## Project structure

```
src/
  app/                      Next.js App Router routes (thin wrappers around screens)
    (site)/layout.tsx       Shared shell: server-rendered nav + footer
    layout.tsx              Root layout: fonts, and the student's Pip look for every avatar (PipLookProvider)
    (site)/(public)/        Landing (page.tsx), about/, how-it-works/, ai-data/, topics/, login/, signup/
    (site)/(app)/           dashboard/ (Home), profile/, learner/[topicId]/, reflect/[sessionId]/, sessions/ (login required)
    api/sessions/           Session API: CRUD, and [id]/turn, pip, progress, review, device-reply for the AI learner
    (focus)/                Full-screen pages with their own header: teach/[sessionId]/ (the workspace), welcome/ (the intro)
    globals.css             Design tokens (colors, fonts, type scale, utilities)
  components/
    ui/                     Button, Card, Badge, Field, SectionHeading
    illustrations/          Pip.tsx (the character), Doodles.tsx (hand-drawn doodles), Icons.tsx (UI icons)
    landing/                Landing page sections (Hero, HowItWorks, WhyPip, ExampleConversation, FinalCta)
    nav/                    SiteNav (server, picks links from the session) + NavBar (client)
    auth/                   Login/signup form pieces, the Navbar's Log in / Hi, name / Log out control
    onboarding/             The first-login intro (Onboarding.tsx) and its practice chat
    pip/                    Pip customization: PipCustomizer, PipSettings (profile), PipLookProvider, the save hook
    screens/                Page-level client components
    LearnerAvatar.tsx       Pip at avatar size, with moods, drawn in the student's saved look
    ChatMessage.tsx, ChatComposer.tsx, ThinkingIndicator.tsx
    TopicCard.tsx, TopicFilters.tsx, TeachingTips.tsx, SessionProgress.tsx
    learning/               The AI learner's panels: beliefs, misconception tracker, flags, progress strip, review
    AiNoticeCard.tsx, DataLine.tsx   "Where your words go" card (no longer on the start screen) and the line under the message box
    ReflectionForm.tsx, SessionCard.tsx, DeleteSessionButton.tsx
    LoadErrorState.tsx, Footer.tsx, Logo.tsx
  lib/
    types.ts                Shared interfaces (Topic, ChatMessage, TeachingSession, LearnerReply, SessionReflection, ...)
    pipLook.ts              Pip's look: options, labels, and the token stored in users.image
    aiData.ts               Every sentence about where student words go (the notice, the intro, /ai-data)
    auth/                   Server helpers (getCurrentUser, requireUser, requireApiUser) and the auth client; see docs/AUTH.md
    rateLimit.ts, errors.ts Per-user limits on starting and saving sessions; friendly error text
    topics.ts, subjects.ts  Topic catalogue (visibleTopics(): only Derivatives is offered) and subject accent colors
    scripts/                Scripted learner conversations, one file per topic
    learner/                The browser client for turns (httpLearner.ts), the scripted learner, and the
                            AI learner in teachable/ (packs, prompts, pipeline, assessor boundary, progress)
    crypto/                 Per-user, per-field encryption for stored session data
    persistence/            SessionStore interface, HttpSessionStore, and PostgreSQL storage for teaching sessions
    hooks/useTeachingSession.ts   Session lifecycle used by the workspace
    sessions.ts, utils.ts   Session creation, summaries, formatting
    __tests__/              Vitest unit tests
e2e/, e2e-auth/, e2e-learning/   Playwright specs (student flow, Home, intro and Pip customization; auth; the AI learner's panels)
scripts/dev-local.mts       npm run dev:local (the app on a throwaway database)
eval/                       Live evaluation of the AI learner (npm run eval)
db/migrations/              Hand-written SQL migrations, applied in number order
```

## Design system

The visual direction is the Pip style tile, [`docs/design/pip-style-tile.png`](docs/design/pip-style-tile.png) (hand-drawn, collegiate, all greens). Tokens live in `src/app/globals.css` under `@theme` and are used as Tailwind utilities:

- Colors: `ivory` (warm paper, the page), `paper` (cards), `mint`, `sage`, `leaf`, `forest` (deep green), `butter` (the only highlight), `charcoal`, `muted`, `line`, `danger`
- Fonts: `font-display` (Space Grotesk) for headings, `font-sans` (Inter) for body, `font-mono` (IBM Plex Mono) for labels and metadata; type scale utilities `type-display`, `type-h1` … `type-h4`, `type-lead`, `type-label`
- Shadows: `shadow-soft`, `shadow-lift` (very light); radii: `rounded-card` (16px), `rounded-xl` controls (12px)
- Hand-drawn utilities: `band` (marker stroke behind a label), `sketch-underline`, `paper-lines` (notebook ruling), `grid-paper`, `focus-ring`, `card`, `card-sage`, `accent-bg` / `accent-text` (per-subject greens from `subjects.ts`)
- Illustrations: Pip in `src/components/illustrations/Pip.tsx` (one `PipHead` drawing, four moods, used by `LearnerAvatar` at avatar size only; since Week 10 a student can pick Pip's hair style, outfit colour and accessory, while the face, moods and line weight never change) and the doodle set in `Doodles.tsx`, which the landing hero is composed from. Functional line icons stay in `Icons.tsx`. The tile and screenshots of each redesign PR are in [`docs/design/`](docs/design/README.md).

## Who did what

The UI never talks to a model or a database directly. Each concern has one interface and one factory function to swap, which is how four people worked in one app without stepping on each other.

### Arielle · frontend and UX

- **Every student-facing screen** in [the student flow](#the-student-flow): landing, about, how it works, the Lesson Library, Meet your learner, the teaching workspace, reflection, past sessions, Home and the profile. Pages are thin wrappers in `src/app/`; the screens live in `src/components/screens/`.
- **Pip and the design system**: the character (`src/components/illustrations/Pip.tsx`), the doodles and icons, the tokens and utilities in `globals.css`, and the [style tile](docs/design/README.md) they come from. In Week 10, Pip customization (hair, outfit, accessory) saved per account.
- **The first-login experience**: the full-screen intro at `/welcome` with its practice chat, and Home as the first screen after login.
- **The learner and storage interfaces the backends plugged into**: `LearnerAdapter`, `SessionStore` and their scripted and local reference implementations, so the UI worked end to end before any backend existed and still runs without one.
- **Docs and tests**: [`docs/PRODUCT.md`](docs/PRODUCT.md), [`docs/EVALUATION.md`](docs/EVALUATION.md), [`docs/CHECKPOINT_1.md`](docs/CHECKPOINT_1.md), and the student-flow browser tests in `e2e/`. The [user-testing notes](docs/user-testing/) were written by the whole team, one area each.

### Chase · AI learner

**Pip is now an AI learner.** See [`docs/AI_LEARNER.md`](docs/AI_LEARNER.md) for setup (an Anthropic API key in `.env.local`), how a turn works, and `npm run eval`. Without a key, the scripted learner described below still runs. Chase also built the learner's panels in the workspace and the reflection page (`src/components/learning/`): what Pip believes, the misconception tracker, flags, the progress strip and the review.

- Which learner answers is chosen on the server, in `learnerTurn()` (`src/lib/learner/teachable/server.ts`): the AI learner when its model settings (`ANTHROPIC_API_KEY` and `LLM_MODEL_*`) are set and the topic has a pack, otherwise the scripted learner (`LearnerAdapter` in `src/lib/learner/adapter.ts`). The browser only calls `POST /api/sessions/[id]/turn` through `postTurn()`; the API key never leaves the server.
- The workspace says which learner is running ("AI learner" or "Demo mode"), and the line under the message box says where messages go.
- Pip's beliefs, progress and review come from `GET /api/sessions/[id]/pip`, `/progress` and `/review`, shaped for students (no answer-key text). See [`docs/AI_LEARNER.md`](docs/AI_LEARNER.md) for the shapes and the components that show them.

### Betania · persistence

- Sessions live in Postgres, in `teaching_sessions` (`db/migrations/0002_teaching_sessions.sql`): one row per session, owned by `user_id` (deleted with the user). `messages`, `pre_explanation` and `reflection` are encrypted per user (`0003_encrypt_teaching_sessions.sql`), and so is `learner_state`, Pip's notebook, which only the server reads (`0004_learner_state.sql`).
- Browser: `getSessionStore()` in `src/lib/persistence/index.ts` returns `HttpSessionStore`, which calls `/api/sessions`. Components use the same `SessionStore` interface as before, plus `createSession(topicId, preExplanation?)`: the server picks every ID.
- Server: `getUserSessionStore(user)` in `src/lib/persistence/server.ts` filters every query by the logged-in user. Routes call `requireApiUser()` first; another user's session answers 404, like a missing one. `PUT` bodies are checked by `parseSessionUpdate()` in `validate.ts` and may change only `status`, `endedAt` and `reflection`. The transcript is written only by the server, through `POST /api/sessions/[id]/turn` (see `docs/AI_LEARNER.md`), so the stored conversation is what actually happened.
- Routes: `GET`/`POST /api/sessions` (`?activeTopicId=` finds the in-progress session for a topic) and `GET`/`PUT`/`DELETE /api/sessions/[id]`.
- Tests run against the throwaway Postgres, which applies `db/migrations/0002+` via `test/appMigrations.ts`. `LocalStorageSessionStore` remains as the reference implementation.

### Anahi · authentication

- See [`docs/AUTH.md`](docs/AUTH.md) for the auth contract: how to get the current user, which pages and API routes are protected, and the data ownership rules.
- `AuthUser` carries `image`, which the frontend uses for the student's Pip look (`src/lib/pipLook.ts`); it is written only through Better Auth's own `updateUser`. Signing up sends a new account to `/welcome`; logging in sends to Home; protected deep links still return to the page that needed the login.

## Documentation

- [`docs/PRODUCT.md`](docs/PRODUCT.md): problem, approach, student journey, design decisions, what is real vs. mocked
- [`docs/EVALUATION.md`](docs/EVALUATION.md): hypothesis, user-testing protocol, rubric, and how we separate engagement from learning
- [`docs/CHECKPOINT_1.md`](docs/CHECKPOINT_1.md): Week 8/9 status, demo script, test results, integration plan
- [`docs/AUTH.md`](docs/AUTH.md): authentication contract (helpers, protected routes, ownership rules, auth tables, env vars)
- [`docs/AI_LEARNER.md`](docs/AI_LEARNER.md): the AI learner: setup, how a turn works, adding topics, evaluation
- [`docs/DEPLOY.md`](docs/DEPLOY.md): deploying to Vercel, environment variables, migrations and smoke tests
- [`docs/user-testing/`](docs/user-testing/): session notes from user testing (homepage, signup and login, a teaching session, the AI learner)
- [`docs/design/`](docs/design/README.md): the style tile, the character decisions, and screenshots from each redesign PR
- [`SECRETS.md`](SECRETS.md): the secrets the app uses, how they're stored, and how each is rotated
- [`ENCRYPTION.md`](ENCRYPTION.md): what's encrypted at rest, how, and the account-data exception
- [`COST-CONTROLS.md`](COST-CONTROLS.md): per-user rate limits and AI spend caps
- [`SECURITY-AUDIT.md`](SECURITY-AUDIT.md): the security audit's findings and where each stands
- [`AI-EVALS.md`](AI-EVALS.md): how the AI learner is evaluated, and the results
- [`AI-SAFETY.md`](AI-SAFETY.md): how the AI learner resists prompt injection and leaking the answer key
- [`AI-CONSENT.md`](AI-CONSENT.md): what students are told about where their messages go

## What the demo deliberately does not do

- The scripted fallback learner does not interpret the student's wording: it advances through a fixed sequence of questions and misconceptions regardless of the reply, and says so on screen. (The AI learner does respond to what was said.)
- The reflection page reports counts and the student's own self-assessment. It does not compute accuracy, mastery, or learning gains.
