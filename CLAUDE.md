# Working in this repo

**The product is the Copilot, at `/copilot2`**: a mobile-first installable PWA for
people who work for themselves. Work on that and nothing else unless asked.

Everything that is not the Copilot is **Launchfly**, an AI website and store
builder that nobody uses. It is deprecated (January 2027) and kept on purpose: do
not build on it, copy its patterns, fix it in passing, take goals from its notes,
or delete it without being asked. `DEPRECATED.md` maps which path is which.

| | Where |
| --- | --- |
| **The Copilot** | `src/app/copilot2/`, `src/app/copilot/_components/` and `copilot.css` (live code, despite the folder's name), `src/app/api/copilot/`, `src/app/p/[code]/`, `src/lib/copilot/`, `scripts/tests/copilot-core.test.ts` |
| **Shared with Launchfly** | The Supabase project, the Next runtime, the WhatsApp provider, Resend, the Apify Maps scraper, `middleware.ts`, and the `hunter_prospects`, `chat_history` and `sales` tables. None of the business logic |
| **Older layouts of the Copilot** | The pages in `src/app/copilot/` and `src/app/lifeos/` |
| **Deprecated** | The rest |

`/copilot2` has three tabs — **Today**, **Money**, **You** — and a talk button beside
them (January 2027). Today is at most three cards, one at a time, and the first says
whether the balance covers the next bill (`lib/copilot/money/cover.ts`,
`todaycards.ts`); You is what works, what is being tested and what to stop (`day.ts`,
`WorksTab.tsx`). COPILOT.md → **Today, Money, You** has the rest. The numbers and the
settings are **Records**, one tap down from You (key `records`, file still
`YouTab.tsx`), and **Decide** and **System**, the tabs before these, are one tap below
that: off the main screens, working, and not to be deleted. Decide is the deck that was
Swipe, now dealing every decision as a card ahead of the businesses
(`lib/copilot/decide.ts`), each card saying why it is there, the pile walkable by
voice (`lib/copilot/walk.ts`); its key and file are still `swipe` / `SwipeTab.tsx`.
System is the tab that was Engine, which was Proof; its key, files, routes and the
connector's `get_proof` are still `proof`. Every old name (`path`, `engine`,
`proof`, `swipe`, …) still opens the screen that took its job. Code and docs that say
Proof or Engine mean System; Swipe means Decide; Path's call and asks are Decide's
cards.

Two docs carry the context this file deliberately does not repeat:

- **`docs/COPILOT.md`** — architecture, the loop, the schema, every API route.
  Read it before changing anything under `src/lib/copilot/`.
- **`docs/DIRECTION.md`** — the thesis, what is deliberately *not* being built,
  and the test a proposed feature has to pass. Read it before proposing one.

---

## Verifying a change

Three commands, in this order. All three must pass before you say a change works.

```bash
npx tsc --noEmit                              # strict; catches most of it
npx tsx scripts/tests/copilot-core.test.ts    # 108 suites, no DB
npm run build                                 # the one that catches route/type drift
```

`npm run build` **requires `.env.local`** with placeholder values for Supabase and
Stripe *and* `DISABLE_EXPENSIVE_AI_FUNCTIONS=true`. Without that flag the build
fails on a pre-existing duplicate registration in `src/lib/inngest/functions/index.js`
(lines 77–78 register `enhancedColdEmailOutreach` twice). That is not your change.
`.claude/hooks/bootstrap-env.sh` writes a usable `.env.local` if one is missing
(and never overwrites a real one). The SessionStart hook runs it for you in a
remote session. In a remote session also run the build (and any dev server) with
`NODE_USE_ENV_PROXY=1`: `next/font/google` downloads Sora with Node's own fetch,
which ignores `HTTPS_PROXY` without it, and the build fails with "next/font/google
queries have exactly one entry" — a network failure, not your change.

**There is no working linter.** `npm run lint` calls `next lint`, which Next 16
removed — it fails with "Invalid project directory provided, no such directory:
.../lint" — and there is no `eslint.config.*` in the repo. So `tsc` is the only
static check. Do not report that lint passed; there is nothing to run.

**Verify UI in a browser, not by reading JSX.** Chromium is at
`/opt/pw-browsers/chromium`; shoot at 390×844. The pattern that works: a
throwaway `src/app/copilot/zz-preview/page.tsx` rendering `<CopilotApp initial={fixture}/>`
(or `src/app/copilot2/zz-preview/page.tsx` rendering `<CopilotApp2 …/>` for the
three-tab layout, so it picks up the calm theme from that layout), screenshot it,
then **delete it and confirm `git status` before committing**.
Never verify inside a `/tmp` worktree — Turbopack rejects a symlinked
`node_modules` with "Symlink node_modules is invalid, it points out of the
filesystem root". Work in the main checkout.

When a layout is wrong, **read the computed box out of the browser** rather than
reasoning at the CSS. `.cp-steps` already existed and sized every `span` inside
it to 14x8, so a new component that reused the name rendered as grey rectangles
with its label stacked on top. Two rounds of theorising missed it; one
`getComputedStyle` found it. Scoping to `.cp-root` does not help when the
collision is inside `.cp-root` — pick class names that are distinctive in a
900-line file, not merely prefixed.

To kill a dev server, find it **by port** (`ss -lptn 'sport = :3000'`, or
`lsof -iTCP:3000 -sTCP:LISTEN` where `ss` is not installed), not by name. `pkill -f "next dev"` matches your own shell's command line and kills the
session (exit code 144) — this has happened twice. A PID file alone is not
enough either: stale servers survive under PIDs it lost track of, and the symptom
is `EADDRINUSE` with a 500 from a half-built `.next`. A production build and a
dev server cannot share `.next`; `rm -rf .next` between them.

---

## Deploying

**Cloudflare Workers Builds watches `v2.7.1`.** That is the deploy branch, not `main`:
a merge to it deploys. (Until December 2026 it was Coolify; docs and comments that say
"the container" or Traefik mean that.) Build command `npx opennextjs-cloudflare build`,
deploy command `npx opennextjs-cloudflare deploy`. Only `/copilot2` and its API are
looked after there; the Launchfly half is bundled along and not checked.

- **Variables live in two lists.** Workers Builds has its own, read while building; the
  Worker's own are read while running. `NEXT_PUBLIC_*` and the SDK keys read at import
  (`SUPABASE_SERVICE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`,
  `STRIPE_SECRET_KEY`, `RESEND_API_KEY`) plus `DISABLE_EXPENSIVE_AI_FUNCTIONS=true` go in both.
- **A Worker is stopped about 30 seconds after it answers**, and `after()` with it. A
  copilot route whose `after()` needs longer goes in `LONG_ROUTES`
  (`cloudflare/routes.ts`), which runs it inside a Durable Object; a test fails when one
  is in neither list. Locally nothing enforces the 30 seconds, so a missing one looks fine.
- **Native modules do not load**: `sharp` is swapped for a stand-in that throws
  (`WORKERS_BUILD` in `next.config.ts`), and `cloudflare/worker.ts` gives pdf.js what it
  misses. `pdfkit` and Stagehand fail there; only Launchfly routes use them.
- **To run it as deployed:** `npx opennextjs-cloudflare build && npx wrangler dev`, with
  the variables in `.dev.vars`; `--test-scheduled` adds `/__scheduled?cron=0+21+*+*+*`.

**Vercel can serve it too**, and is where a free account has to: Workers Free allows 10 ms
of CPU and 50 subrequests a request, and one load of the copilot's home passes both
(error 1102, "Too many subrequests"). Its production branch is `v2.7.2-today` since January
2027: **a push there is live**.
`vercel.json` schedules the nightly pass there and only that: the Launchfly `/api/cron/*`
jobs message people and spend model credits, so they stay off. Leave `CRON_SECRET` off the
host that is not in use, or the pass runs twice a night. Uploads over 4.5 MB are refused by
Vercel before they reach the app.

**On Workers, `vercel.json` crons are inert.** The nightly pass is a Cron Trigger in `wrangler.jsonc`
(`0 21 * * *`, UTC), which `cloudflare/worker.ts` turns into a call to
`/api/copilot/cron/daily`; the Launchfly `/api/cron/*` routes are not scheduled. It needs
`CRON_SECRET` or `COPILOT_CRON_SECRET` on the Worker, and a failed run is red under the
Worker's Cron Events. To check it has run:

```sql
select kind, agent, status, finished_at from copilot_agent_runs order by started_at desc limit 10;
```

To see what the pass does without waiting for 21:00, use You → Nightly run →
**Run again** in `/copilot2`. It runs the cron's own code path (`runNightlyPass`)
for your account and reports each step on that row. It records
`reason = 'nightly_now'`, never `cron`, so it cannot make a schedule that never
fires look alive. Each pass, from either caller, is a `copilot_agent_runs` row
with `kind = 'nightly'`.

To find out what is actually missing rather than guessing, paste
`scripts/sql/copilot-schema-check.sql` into the Supabase SQL editor: every row
it returns is a column or table the code expects and the database lacks, with
the file that adds it. No rows and a `PGRST204` still showing means the cache is
stale, not the schema — `notify pgrst, 'reload schema';`.

The app's own web searches (`copilot_hunts`, 20260925) need `EXA_API_KEY` and
that migration. Without either, Maps and feeds run as before and the Scout (in the
crew on System) says what is missing — there is no screen of searches to check instead.

Bank statements (`copilot_money_*`, `copilot_transactions`,
`copilot_counterparties`, 20260929) need that migration and nothing else for CSV
and OFX. PDFs and screenshots are read by a model: the brief's, or
`COPILOT_STATEMENT_MODEL` when the brief's model does not take images. Without
the migration the Bank statements sheet says it is not set up and
`/api/copilot/health` names the file.

Every money figure is counted in one main currency (Settings → Currency), and
statements in others are converted at ECB daily rates fetched from
`api.frankfurter.dev` (`COPILOT_FX_URL` overrides). That needs outbound HTTPS
from the container, and `20260930_copilot_fx.sql` to cache the rates — without
the table they are kept in memory and fetched again after each restart; without
the network, rows in other currencies are left out of the figures and the
screen says why. The remote dev sandbox's network policy blocks that host: test
conversion against a local stand-in on `COPILOT_FX_URL`.

The Money tab (`copilot_transactions.category`, `note`, `repeat`, 20261001)
needs that migration and nothing else; without it the tab says so. Logging a
move in another currency also needs `20261002_copilot_book_entered.sql`; without
it that alone is refused, naming the file. A debt with no due date needs
`20270101_copilot_owed_undated.sql`; without it a debt asks for a date. The share target (a budget app's
Export → Share → Copilot) and the Log money shortcut's move to `/copilot2/log`
need the app reinstalled, or Chrome's next refresh of it; the old shortcut URL
redirects meanwhile.

**The count link** (You → Records → Sign-ups and sales, `/api/copilot/signal/*`)
needs no migration and no new secret: links are signed with a key derived from
`COPILOT_SESSION_SECRET`, signals are `copilot_events` rows, sales are
`copilot_outcomes` with `source = 'webhook'`. The addresses it shows are built
from `NEXT_PUBLIC_APP_URL`, and `/api/copilot/signal/*` must be reachable from
the outside (Stripe, form tools). Rotating the session secret ends every link. If
the app is what you sell, set `COPILOT_OWN_COUNT_LINK` to your own link and each
new account counts as a sign-up on System; `/api/copilot/health` says when
it is set and wrong.

**People who said it** (a conversation bet's posts, dealt as cards on Decide) needs `EXA_API_KEY` and
no migration: searches and set-asides are `copilot_events` rows, and each post kept
spends one of the month's matches. Without the key the section is not shown.

**Your page** (a landing page put online from its sheet, `/p/<code>`) needs no
migration and no new secret: the address is signed with a key derived from
`COPILOT_SESSION_SECRET` (rotating it changes every page's address), and states and
counts are `copilot_events` rows. The address shown is built from
`NEXT_PUBLIC_APP_URL`, and `/p/*` and `/api/copilot/page/*` must be reachable from
the outside. The page is served by a route, not a page, so the root layout's
script and service worker stay off it; its policy lets one script run by nonce.

**The Claude connector** (You → Claude, `/api/copilot/mcp`) needs no migration
and no new secret: its client ids, codes and tokens are signed with a key derived
from `COPILOT_SESSION_SECRET`, and its few rows are `copilot_events`. It does need
`NEXT_PUBLIC_APP_URL` set to the public origin — the address the sheet shows, the
discovery document's `resource` and every token's audience are built from it, and
Claude refuses a mismatch — and `/.well-known/*` and `/api/copilot/*` reachable
from Anthropic's `160.79.104.0/21`. Rotating the session secret ends every
connection; each has to be added again. Proposing (`copilot.propose`) is a tick
on the consent screen: a connection made before it, or without the tick, only
reads — disconnect it under You → Claude and connect again to let it propose.

**Workers** (who a handed-over job goes to, `src/lib/copilot/workers.ts`) need no
migration: hand-overs, the app's checks, a session's reports and the calls
waiting on an OK are `copilot_events` rows. With none registered nothing picks a
job up, and the card says so. The **Writer** is on whenever the app has a model
(`COPILOT_AI_API_KEY`) and takes every writing job; the **n8n worker** is
`COPILOT_JOBS_URL`, as before; `COPILOT_WORKERS` adds more (the env block in
COPILOT.md), and a bad entry is refused rather than repaired — the crew sheet and
`/api/copilot/health` say why. **The Claude agent** needs `ANTHROPIC_API_KEY` and
the two ids `npx tsx scripts/managed/setup.ts --networking unrestricted` prints.
Networking is asked for, never defaulted (`--networking limited --hosts a.com,b.com`
keeps the web tools to those hosts). Run it again whenever `AGENT_CONFIG_VERSION`
in `managedwire.ts` changes; it updates the same agents rather than adding new
ones. Its webhook is optional: under Claude Console → Manage → Webhooks add
`<NEXT_PUBLIC_APP_URL>/api/copilot/workers/claude/webhook` for the `session.*`
events and set `ANTHROPIC_WEBHOOK_SIGNING_KEY` to its `whsec_` secret. Without
the key the route refuses every delivery and each run of the commission job
(the nightly pass, Run again) reads the sessions back instead — results land
then rather than within seconds. A job's dollar cap is its minutes ×
`COPILOT_MANAGED_CENTS_PER_MINUTE` (5¢), never under 50¢ or over
`COPILOT_MANAGED_MAX_CENTS` (1500).

**Your accounts** (You → Your accounts) show only while the Claude agent is
registered, and need no migration. They need `NEXT_PUBLIC_APP_URL`: an
account's consent screen sends the person back to
`/api/copilot/accounts/callback` on it. The tokens go straight into a vault at
Anthropic under the app's `ANTHROPIC_API_KEY` and never into a row. Only an
account whose server speaks MCP over HTTPS can be connected — through its own
OAuth (discovery, dynamic client registration, PKCE) or a token the person
pastes.

**A bet's plan** (System, `betplan.ts`, `planrun.ts`) needs no migration: the plan
and each crew step's runs are `copilot_events` rows (`lab_plan`, `lab_plan_run`).
Its crew is whatever is configured — the Scout needs `EXA_API_KEY`, drafts and the
Writer a model, research a worker (`COPILOT_JOBS_URL` or the Claude agent) — and a
step none of them can take is drawn as the person's. The nightly pass takes every
running bet's plan up again in its jobs step (`bet_plan`, before `commission`).

**Ideas** (System, `ideas.ts writeIdeaSet`) need no migration: six are written,
read again by a second call that only sets aside, and three kept; what the review
set aside is on the `lab_ideas` row, and a set it did not read says so under the
card. `COPILOT_IDEAS_MODEL` (optional `COPILOT_IDEAS_API_KEY` /
`COPILOT_IDEAS_BASE_URL`) gives them a stronger model than the brief's — pick one
with `npx tsx scripts/copilot-ideas-eval.ts <model…> [--judge <model>]`, which runs
the real write on three fixture businesses. A Responses stand-in must answer the
review too (its system prompt starts "You review experiments"), or every set reads
"Not read again".

**Testing the plan:** the whole loop — Start, the Scout's search, the Writer's
project dispatched and checked, the card polling to "Done, and checked", "Try
again" after a failed draft, the night's search once everyone found was set aside —
runs against a dev server on in-memory stand-ins for PostgREST, the Responses API
and Exa (`COPILOT_EXA_URL` is Exa's full search address). The PostgREST stand-in
must fill `copilot_agent_runs`' defaults (`status` 'running', `started_at`) or "Run
again" fails `unknown status "undefined"`, and the free plan allows one brief a day,
which the page's own first load spends: delete `copilot_rate_limits` rows before
starting a pass. A Writer stand-in has to number a list the job names a count for
("Write five questions") — the check counts only numbered or bulleted lines, as the
Writer's prompt asks for.

**Testing the connector:** Allow on the consent screen answers with a 303 to
claude.ai, and a Playwright route handler does not see a redirect's target — read
the `Location` of the `/api/copilot/oauth/authorize` response instead. The whole
flow (register → consent → token → MCP → refresh → revoke) runs against a dev
server whose `NEXT_PUBLIC_SUPABASE_URL` points at an in-memory stand-in for
Supabase's REST API; sign the session cookie as
`pid.hmac_sha256(COPILOT_SESSION_SECRET, pid)`. Claude cannot reach a sandbox:
to try a real connection, deploy, then add the address from You → Claude.

**Testing the bet's search and the page:** `COPILOT_EXA_URL` points the Exa calls at
a stand-in (as `COPILOT_FX_URL` does for rates), and `COPILOT_AI_API_KEY` with
`COPILOT_AI_BASE_URL` at a Responses API stand-in writes the searches. The whole
loop — search, talk logged from a post, set aside, publish, a stranger's open and
tap, the owner's visit not counted — runs against a dev server whose
`NEXT_PUBLIC_SUPABASE_URL` points at an in-memory PostgREST stand-in. Open the page
in a context without the session cookie: the owner's own visits are not counted, by
design. A forged code answers 404, and a `GET` on the count's address counts nothing.

**Testing the work layer:** `COPILOT_ANTHROPIC_BASE_URL` points the Managed
Agents calls (sessions, their events, vaults) at a stand-in; the Writer's one
call goes to `COPILOT_AI_BASE_URL` like every other model call. Sign a webhook
delivery with the `standardwebhooks` package the SDK already pulls in
(`new Webhook(whsec).sign(id, date, body)`, sent as `webhook-id`,
`webhook-timestamp` in seconds and `webhook-signature`): the route answers 204
and reads the session back in `after()`, so assert on what reached the stand-in,
not on the response. `COPILOT_LINKCHECK=off` when the links in a stand-in's
reports go nowhere (they read "not checked", which never fails a delivery), and
`COPILOT_ACCOUNTS_ALLOW_LOCAL=1` to connect an account whose MCP server is on
localhost — otherwise the account flow refuses http and private addresses. Start
a dev server a test spawns `detached`, stop its process group in a `finally`,
and still check the port before the next run (above): one outlived its test
here.

**Testing offline:** Playwright's `setOffline` does not cover a service
worker's own requests, and `public/sw.js` passes the page's API calls through
itself — so an "offline" test with it quietly sends everything. Stop the server
instead, with `launchPersistentContext` so the worker, its caches and the
outbox survive between the phases. Where no browser will register the worker,
`offlineSuite` in the tests runs `public/sw.js` itself against a stand-in cache, and
the page can be tried from its saved HTML with every other request refused.

**Testing Today and You:** everything on them is a `copilot_events` row or the book's,
so an in-memory PostgREST stand-in covers it. What was put away is kept on the phone
for the day (`cp2.today.<pid>`), and answers not yet sent in `cp2.day.queue.<pid>`:
clear both for a fresh day. A card opens WhatsApp by clicking a link, so record
`HTMLAnchorElement.prototype.click` as for the deck. Take the account read away
(`copilot_profiles` answering 500) as well as the book: `/copilot2` must say it cannot
open, never show the first run. The stand-in must answer `select` with those columns only:
given whole rows, a bill moved on "Yes" (`moveBill`) copies its id into next month's row
and both move, which the real database does not do. And sign in on another name
(`sample.localhost:3100`), since cookies are shared between ports of one host.

**Testing the deck (Decide):** a right swipe hands `sms:`, `tel:` and `mailto:` to
the phone's own apps. Headless Chromium has none, and its "open external app"
prompt then swallows every click on the page — the test looks like a dead
button. Wrap `HTMLAnchorElement.prototype.click` in an init script to record
those links instead (the tab opens them as a clicked link for this reason). The
cards' messages need a model: a stand-in must answer the Responses API
(`/v1/responses`), which is what the AI SDK calls. Test the drag with touch, not
the mouse: a `hasTouch` context and CDP `Input.dispatchTouchEvent`. Only touch
input goes through `touch-action`, and a mouse-drag test passed while on every
phone the card moved a few pixels and sprang back (COPILOT.md → **Swipe**).
A drag never starts on a decision card's own answers (`NO_DRAG` in `SwipeTab.tsx`:
the call's buttons, how a conversation ended), so a touch test that lands on "I
did it" moves nothing and looks broken — start it on the card's title. A post
already opened is read from `localStorage` (`cp2.voices.opened:<pid>`) after
mount: set it in an init script to see "did they answer?". Answer the API with
errors and a post set aside must come back, said — the failure path is the test.
The pile is kept for the day in `sessionStorage` — `cp2.swipe.gone.<pid>`,
`cp2.swipe.later.<pid>`, `cp2.swipe.top.<pid>` and the chip, `cp2.deck.focus.<pid>`
— so a test that loads twice in one context starts where the last left off: use
a new context for a fresh pile. With the API failing, "Not a fit" on a post deals
it again by design, so walking the pile in a test means Later (the bar's fourth
place), not the left answer.

**Testing the walk through Decide:** the stand-in `SpeechRecognition` (above,
under the mic) answers each `start()` with the next phrase from a queue the test
fills — `window.__heard.push('why', 'later', 'yes')` — and a stand-in
`speechSynthesis` records each `speak` and calls `onend` at once. Define
`speechSynthesis` with `Object.defineProperty`: Chromium's own is a getter, and a
plain assignment is ignored. A spoken yes that opens a sheet makes the walk wait
for Listen, so refill the queue before tapping it. Run it against the failing
API too: what an answer came to is spoken before the next card, and that line is
the check.

**Testing the mic:** headless Chromium has no microphone, and its own
`webkitSpeechRecognition` fails. Put a stand-in `SpeechRecognition` on the page
with `addInitScript` that fires `onresult`/`onend` for a set phrase (or
`onerror` with `not-allowed`, `no-speech`); delete both constructors to see the
+ the header shows where a browser has none. A question the Ask sheet can count
(`askedOutright` in `tell.ts`) opens it and is answered aloud: headless Chromium
has no voice either, so define `window.speechSynthesis` and
`SpeechSynthesisUtterance` in the same init script and record what `speak` was
given. The Ask sheet reads the book a month at a time
(`/api/copilot/money/book?month=`) and calls `/api/copilot/asked` only when the
home says a model is configured (`home.ai`) and its rules missed. Anything else
said that is not plainly money goes to `/api/copilot/tell` under the same flag;
answer these routes with `page.route` to see each sheet, or leave `ai` off and
the rules sort it in the browser.

Migrations are **not** applied automatically. `supabase/migrations/*.sql` are run
by hand in the Supabase SQL editor. Several are still unapplied in production —
a missing column shows up as a runtime error like `column "plan" does not exist`,
so when something works locally and not in production, suspect this first.

**A partial unique index and an upsert do not mix.** PostgREST's `on_conflict`
emits no index predicate, so Postgres cannot infer a `where`-qualified index: the
write fails `42P10` every time. `20260917` shipped one, every nightly proposal
was swallowed, and half a feature was dead on arrival with no visible symptom
until `20260918` dropped the predicate.

Write every migration **additive and idempotent** (`add column if not exists`,
`create table if not exists`), and write read paths so a missing column or table
degrades to an empty state rather than a blank screen — code and schema deploy
separately here and will be out of order.

---

## Git

- One branch per change, off the **latest `origin/v2.7.1`**. One PR, based on
  `v2.7.1`.
- **Never push to a merged PR.** It cannot track new work. Branch fresh from
  `origin/v2.7.1` and open a new PR. (This has been got wrong three times.)
- **Never base a PR on another feature branch.** GitHub only retargets an open
  PR onto the repo default branch, and only when the base branch is deleted —
  so a stacked PR merges into the wrong branch and the work silently never
  reaches `v2.7.1`. (This has been got wrong once, and cost two phases.)
- Commit messages explain *why*, in prose. Look at recent history for the voice.
- Open a PR against `v2.7.1` for every change you push, without waiting to be
  asked and without only offering one: the owner reviews and merges from PRs,
  so a pushed branch with no PR is work nobody is looking at.

---

## Invariants

Each of these is load-bearing and each has a story. Do not "simplify" one away
without reading why it exists.

1. **Nothing drafts from a blank offer.** `offerIsEmpty()` gates the agent
   prompt, the starter, the draft route and `persistBrief`. 44 messages were
   written from a blank offer and 0 were sent; a message written from nothing is
   not the user's.
2. **The user's numbers are never invented.** Skill levels and estimated
   percentages were deleted in `3eaa03f`. If a number is shown it is computed
   from rows the user created. A lesson with no URL is not rendered.
3. **Sourced beats inferred, always.** An LLM guess is capped at
   `INFERRED_SCORE_CAP` and can never outrank a real listing.
4. **Nobody sends under an identity they do not own.** See the multi-user rule
   at the top of `docs/COPILOT.md`. Server WhatsApp/Resend credentials are the
   operator's and are never used on a user's behalf.
5. **"Ignored" is inferred, never asked** (`gradeDecisions`). Self-reported
   neglect produces a record that cannot tell you which calls were wrong.
6. **Free supply is not metered.** `SupplyAdapter.billable` — a free adapter
   must not spend a paid allowance.
7. **Never advertise a capability with no route behind it.** `emailApi` was
   sold on the pricing page while `setSendMode()` had no caller; a test now
   fails if it comes back.
8. **A one-time token is never spent by a `GET`.** Gmail scans every link in an
   email and Resend rewrites them through its own click tracker, so a magic
   link consumed on `GET` is dead before the recipient taps it — this locked
   the live account out. The `GET` peeks; a `POST` behind a real button
   consumes.
9. **CSS is scoped.** Everything lives under `.cp-root` in
   `src/app/copilot/copilot.css`, and every calm-theme rule under
   `.cp-root[data-theme="soft"]`. A test walks the theme block and fails on an
   unscoped rule. Scoping is not namespacing — see the browser note above.
10. **A worker cannot mark its own homework.** The commission result body carries
    a `status`; it is parsed and discarded. `nextStatus` computes state from the
    events, and a `needs_you` always outranks a `done` — otherwise reporting
    success is the cheapest way to look successful, and "done" becomes how an
    unapproved action slips past the person meant to approve it. `blocked` is the
    user's to clear and only theirs.
11. **`commit` is never autonomous.** Not "not yet". An agent that can spend your
    money while you are walking is worth *less* than one that cannot, because you
    would have to audit everything it did — the exact cost this product exists to
    remove. `reach` is gated too, but for a different reason: invariant 4.
12. **Two sources and never a third.** The working file holds what the user said
    (`you`) and what the rows show (`observed`, carrying its count). There is no
    `inferred` tier: the app does not form a view about somebody's business and
    feed that view back to itself as context. Invariant 2, at the level of prose.
13. **Nothing fails silently.** "It did not crash" is not "it was fine". Three
    bugs in one week shared one shape — a component failed, the failure was
    swallowed, and the screen reported calm: an agent died and the card read
    "Nothing back yet" forever; an index failed `42P10` nightly and the sheet
    looked like an account nothing had been noticed about; a dispatch threw into
    a `console.error` while the app said "Handed over". That last one had a
    comment explaining why it was fine. Every `catch` must either surface the
    reason to the screen or record it where the screen can read it.

---

## House style

- **Comments explain why, not what.** The codebase is dense with reasons —
  match that. A comment that restates the code is noise; one that records the
  failure a line prevents is the point.
- Pure logic goes in `src/lib/copilot/*.ts` with no DB import, so
  `copilot-core.test.ts` can cover it. DB access goes in `store.ts`,
  `execution.ts`, `outcomes.ts`.
- Tests are plain `node:assert/strict` in one file, one `async function` per
  suite, appended at the end with its own imports and a `.catch()` call. No
  framework.
- Copy is written for one specific person under real pressure: concrete, short,
  no filler, second person. "Runway is 3.4 months, so unsent work is the
  expensive kind" — not "consider prioritising your outreach".
