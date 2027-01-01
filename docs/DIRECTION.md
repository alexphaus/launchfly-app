# Direction

What this product is for, what it is deliberately not, and the test a proposed
feature has to pass. `COPILOT.md` says how the thing works; this says why it
works that way, so a decision does not get re-litigated every few weeks.

Written for whoever picks this up next, including an agent starting cold.

Last substantially revised **January 2027**, when the front of the app was given
one job. See **Never be short on rent again**, which comes before the rest: the
thesis below it was written in **September 2026** for the outbound half, which is
still here and no longer on the main screens.

---

## Never be short on rent again

For people who work for themselves, Filipino freelancers first. The app says days
before when the balance will not cover the next bill, by how much, and who owes them
enough to fix it, with the message ready.

Why this and not the outbound engine: after months of living with the whole app its
owner opened one tab a day, Money, and called the rest no practical use. What they
did daily is the evidence; what they were shown daily is not.

It passes the survival test below. The gap is a sum over rows the person logged:
the balance, the bills, the debts. An agent with a good memory has none of the three.

What it rules out, for now:

- **A fourth tab, and a fourth card.** Today stops at three and says so.
- **"Found for you".** Events, places and trips have no source behind them, and a
  suggestion made up is invariant 2 broken. It waits for a real feed.
- **A pattern before the days exist.** Fourteen at least, with the count shown.
- **Asking on somebody's behalf.** The message is theirs, sent from their own app.

---

## The one-line thesis

> **Persistent, outcome-compounding outbound infrastructure for people who sell
> to local businesses on WhatsApp.**

This document used to plan for one threat: frontier models getting better at
reasoning, writing and advice. That was the wrong threat. What arrived was not a
better model but a better **harness** — a personal agent with persistent memory,
a built-in cron and a gateway into WhatsApp, self-hosted and MIT-licensed. Half
the list that used to sit here has been cut because that harness now does it,
free.

What is left, and why each one survives:

- **A maintained supply pool.** 140 deduped businesses keyed by `place_id`, with
  contact channels, segment, rating and pain signals, refreshed under a budget.
  That is a database and a scraping bill, not a memory file.
- **Aggregate demand computed over that pool.** "Facebook ads appears in 40 of
  *your* 140 matches and is not in your offer" is a group-by minus the offer
  text. Recall cannot produce it; only rows can.
- **A truthful outcome ledger.** This execution, this body, this recipient, sent
  at this timestamp, reply matched at this one, won for this amount — joined.
  Measurement about the world, not an agent's self-report about its own
  behaviour.
- **A decision record that grades itself.** One call, one named metric, read back
  three days later against a stored snapshot.

The property those four share is the whole thesis:

> **Rows, not recollection.**

Anything this product can only *remember* is commodity now. Anything it can
*compute over* is not.

## The survival test

The old test asked whether a ten-times-better model would make a feature
redundant. It passed things it should have failed, because the competition was
never going to be a raw model — it was going to be a model with memory, a
scheduler and your WhatsApp session. Ask this instead:

> **Could a self-hosted personal agent with persistent memory, a cron and a
> WhatsApp gateway do this after a week of use — or does it need rows it never
> collected?**

**Needs rows** → build it. The supply pool, demand aggregation, the outcome
ledger, decision grading, the send queue.

**A week of memory covers it** → do not. Morning briefs, insight and advice,
drafting an opener, remembering preferences, nudges, "what should I do today".
These are not weak features. They are someone else's product now, given away
and self-hosted, and building a nicer one is competing on the only ground the
competition has already conceded for free.

---

## The harness threat

Recorded **September 2026**, with names and dates, because a document that says
"nothing general can do this" ages badly without them.

**OpenClaw**, and its successor **Hermes Agent** (Nous Research, February 2026,
MIT, self-hosted), are personal agents with persistent memory across sessions, a
built-in cron, subagents, and one gateway reaching 20+ platforms including
WhatsApp, Telegram, Signal and Slack. Hermes additionally claims a learning loop
that builds skills from experience. They run on the user's own machine, which
means they hold the user's own WhatsApp session.

Six layers this document used to claim. Four of them fell:

| Layer once claimed here | Verdict |
| --- | --- |
| Memory of the user across sessions | **Gone.** Persistent, and improving on its own. |
| Running while you sleep | **Gone.** Built-in cron. |
| The read — insight, advice, "what matters today" | **Gone.** On a better model than the one writing our briefs. |
| **"From you" delivery** | **Gone, and theirs is better.** An agent holding your WhatsApp session sends as you properly; a deep link is a workaround for not having one. Invariant 4 — nobody sends under an identity they do not own — is served better by software on your own laptop than by anything server-side. |
| Real-world supply joined up | **Holds.** They can call a scraper once. They do not maintain a deduped pool across months under a budget. |
| Aggregate demand from your own pool | **Holds**, and is the strongest thing in the product. |
| A truthful system of record | **Holds.** Their learning is an agent's self-report about its own behaviour; this is measurement about the world. |
| A decision, and whether it was right | **Holds.** Needs snapshots over time, not recall. |

Nothing stops Hermes adding a database. The durable part was never the schema —
it is the maintained pool and the outcome joins, which are operational work
rather than code.

**The uncomfortable corroboration.** This app's own funnel already ran the
experiment: 140 matched → 44 drafted → **0 sent**, 6 meetings happening outside
it, and its author preferring Claude and Grok for thinking. The layers a general
harness takes are almost exactly the layers of this app that were never used.
The threat is not a forecast. It is in the usage data, and it predates the
competition.

**The direction that follows — argued, not decided.** Stop competing on the
surface; become the tool the harness calls. Hermes and OpenClaw both take tools
and skills. A skill exposing `matches()`, `demand()`, `queue()` and
`record_outcome()` gives someone their own agent *plus* a substrate they cannot
keep in a Markdown file: the harness delivers the morning message, which it does
better than a PWA, and this supplies the numbers that stop it being generic.
Most of the routes already exist under `/api/copilot/*`; the gap is an MCP
server and auth scoping. Carried as an open question below rather than as a
plan, because no external user has been asked.

Sources, as of this revision: [openclaw.ai](https://openclaw.ai/) ·
[hermes-agent.nousresearch.com](https://hermes-agent.nousresearch.com/) ·
[Hermes feature overview](https://hermes-agent.nousresearch.com/docs/user-guide/features/overview)

---

## What is deliberately not built

Each of these was considered and declined. Reopen one only with a reason that is
new.

- **A general "life OS" surface.** Habits, journaling, health, relationships as
  their own screens. The original brief called this "expand later if validated";
  it has not been validated. *Two taps were let in, in January 2027, on the owner's
  word:* how you slept, because after a bad night Today is one card, and one
  fourteen-day test at a time, because only the person can say what works for them.
  No streaks, no scores, no charts of either. Life context belongs as *ranking input* inside the
  You sheet — runway, capacity, goals — never as screens.
  *One screen reopened in October 2026, with a reason that is new:* money is not
  life context here, it is the survival test's own input, and it was the one
  number still a month stale. Its owner spends cash, logs it in a budgeting
  app, and fed that app's CSV to this one by hand — so runway was always as old
  as the last export. The **Money tab** is that app's one used screen and
  nothing else of it: log a move, the list under the balance, the calendar. No
  charts, no budgets, no analytics — each of those would be a screen about
  money, which is still declined. What earns the tab is that a logged row is an
  ordinary transaction every read already takes: runway moves when a coffee is
  logged. See COPILOT.md → **The money book**.
- **A decision engine over domains the app cannot observe.** A leverage formula
  ranking "collect the deposit" against "finish the demo" is arithmetic on
  invented numbers until those things are actually in the system. Add the sensor
  first, then the ranking.
- **A general reality-ingestion bus**, entity resolution across sources, or
  autonomous execution without approval. Months of work; changes no decision
  this quarter.
- **New supply adapters** until the send side has a pulse. Supply is the surplus.
  *Reopened in September 2026 with a reason that is new:* that was about volume
  on the owner's own account. A second persona showed the problem is relevance —
  sixty matches from the wrong Toledo, for someone who does not sell to local
  trades at all. The answer taken was not more adapters but **hunts**: web
  searches the app plans for itself from what the user told it, every find
  held to a real link. See COPILOT.md → **What it looks for is worked out**.
- **`emailApi` as a sold feature.** `setSendMode()` has no route calling it. A
  test fails if the pricing page advertises it again.
- **A file on every person.** A contact list, a map of who knows whom, a
  follow-up cadence for everyone you have met. Considered in October 2026, when
  networking came up as information acquisition, and declined: the app keeps
  conversations by what each one was — who they were to the business, what they
  said, what they committed — and an introduction until it is followed, because
  those are rows a bet and a model can read. A person's file is a CRM, and a
  harness keeps contacts better. A weekly quota of conversations went with it:
  advice dressed as a test.
- **An assistant to talk things over with.** Considered in October 2026, when
  its owner asked for the mic to open a voice assistant for ideas, leverage and
  updates, "like talking to a person". Declined as a chat: open conversation is
  what Claude and ChatGPT do, better than this app would and given away — the
  survival test's "a week of memory covers it". What was built is the half only
  this app has: what is said is sorted into the rows it belongs in, held to the
  words, kept by a tap, and a question about those rows is counted and said
  back. Talking it over goes to Claude with the record attached: the connector
  under You → Claude, or Ask's copy.
- **Competing with Claude Code on building.** The app should *export* what it
  knows to a model, not try to be one. A context pack the user pastes into a
  chat is the honest version of "help me build this".
  *One thing reopened in October 2026, with a reason that is new:* putting a
  landing page online is not building one. The page is the version the person
  kept, as text, with one button to their own channel — no editor, no layout, no
  design — and it exists because a page that is only text in a sheet is
  somewhere no buyer can find, and how they hear could not be counted without it.
  Anything more than that one page is still declined.
- **A score, a market size, or a validation report on an idea.** Considered in
  October 2026, when its owner asked whether the app could be where they go for
  ideas and validation, and declined. Every idea validator sells exactly that, a
  model gives one for nothing, and it is a number nobody counted (invariant 2).
  The app's answer to "will people want it" is a count — from the rows, or the
  person's own log — against a line written before it started; an idea waits on
  the shelf with its test, never with a verdict on its worth.
- **Competing on the morning message.** A self-hosted harness already delivers a
  daily brief over WhatsApp with better memory and a better model. A nicer
  version of that is the one thing the competition gives away. The **send queue**
  stays a real screen — one-tap approve over a thirty-item queue genuinely beats
  a chat thread — but the brief text, the lesson and the nudges are not worth
  defending.

---

## How it got here

Three narrowing passes, each driven by the app's own numbers rather than by
opinion. Worth knowing so the same ground is not re-covered.

**The funnel that forced it.** 140 matched → 44 drafted → **0 sent**, while 6
meetings and 2 replies happened *outside* the app. Supply was never the problem.

Two diagnoses came from reading the code, not from any critique:

1. **Older drafts were invisible.** `loadHome` selected plan rows for
   `for_date = today` only, so a Tuesday draft vanished on Wednesday while still
   blocking a fresh one. Hence: the send queue is built from
   `copilot_executions`, any date — never from today's plan.
2. **`demandGap` counted the user's own targeting as demand.** "Pest control 20"
   (a segment the user chose) sat beside "running Facebook ads 40" (a want).
   Hence: segment is a grouping key; only tags and pain signals are demand.

**Phase 0** — Today became a send queue; nothing drafts from a blank offer.
**Phase 1** — four tabs became three (Today / Pipeline / Signals); You moved
behind the header avatar. Vanity counters ("3 new matches") deleted.
**Phase 2** — Signals became the product: demand over time, per segment, with
two actions (add to offer, stop matching) and a weekly push.
**Then** — `/lifeos`, a second calm-themed shell over the same three tabs, so
two personas can be tested without forking the app.
**Then** — the decision layer: every brief now ends in one call with a trade-off
and a metric, and the record grades itself against the ledger.
**Then** — `/copilot2`, four tabs (Today / Matches / Work / You), from its
owner's own verdict that the two-tab app had too many things and no single reason
to open it. Built as a second layout over the same data rather than a rework, so
the two can be compared by living with them. It adds one sensor — deep work,
logged by hand — and no new ranking. See COPILOT.md → **Four tabs**.
**Then** — hunts, twice. First as searches the user wrote and managed, beyond
"segment in area" on Maps. Then, on its owner's verdict that this made finding
people their job again — "serve, not configure" — as the app's own: planned from
the offer, the working file and the goals, retired when they bring in nothing
anybody drafts, never shown. Matches lost its setup with them: no "looking for",
no poor fits, no queue sheet — only what the ranker recommends, and one tap to
act on it. See COPILOT.md → **What it looks for is worked out, not configured**.
**Then** — the Path. Four drafts of a better Work tab (an honest take with
tests, a live machine, a milestone path, a weekly quota) all met the same
verdict: static sections competing for attention, nothing that changes, content
gettable from the call, You or the handover. The answer was that Today and Work
were halves of one question — where am I, and what moves it — and on a time axis
they are one stream: what moved above, "you are here" with the call, the
planner's next steps below, a ladder of rungs every one of which is a count the
funnel already keeps. Three tabs: Path · Matches · You. No new sensor and no new
ranking; the past is rows, the future is the Moves. Then it was made to move and
say so: a rung reached is dated where it happened, the plan names what left it
and why, every step carries the planner's reason, and one swap is suggested only
where hours and replies sit side by side.
**Then** — Work back, beside the Path. With the machine and the team under the
numbers on You, its owner found the separation was the point: the Path is what
to do and what moved, Work is the business being built — the offer, the
machine, the team and the projects in full. Four tabs: Path · Matches · Work ·
You. See COPILOT.md → **Four tabs**. (Money joined them later, and Swipe took
Matches' place: COPILOT.md → **Swipe**.)
**Then** — the Path as a plan, not a log. The stream put everything on one axis
and weighted it evenly, so the part a person opens it for — what now, and where
is this going — was a short list under a long log. Now the evidence above "you
are here" is only what taught something, the centre is one move sized to the
time the user set, and below it the plan walks their first goal back through
their own funnel: money → clients at their price → sends at their rate → days
at their capacity, each estimate marked early until the sample is real, and a
checkpoint saying when the guesses become numbers. It passes the survival test
for the same reason the rest does: an agent with memory can write a roadmap;
"10 clients at your $150, about 45 sends at the rate your own 9 earned" needs
the ledger. Goals past the first are named, not planned.
**Then** — the plan drawn for the person, not walked back through the funnel.
The ladder was the same for everybody, and its owner's verdict on it was the
brief: static, hardcoded, outbound-centric, where the want was a plan that
understands the goals — a job, a property, a skill, a business — and orders them
by what is achievable now, quick wins first, then the long pulls, redrawn as
things work. That reverses "arithmetic rather than a written roadmap" above,
knowingly: a model now writes the order, the milestones and the steps. What
keeps it on this side of the survival test is what it is drawn *from* and what
it is not allowed to write. It reads the ledger — replies, payments, hours,
research that finished, and what the person did with every step of the last
plan — and it cannot write a number the input did not contain, cannot mark
anything done, and never sees its own earlier reasoning. A harness with memory
can write a roadmap; one redrawn from which of last week's steps you actually
ticked, and what came back from them, needs the rows. The funnel plan stays
where there is no model to draw with. See COPILOT.md → **The plan is drawn, not
walked back**.

**Then** — the plan as a judgement, not a reordering. Its owner's verdict on the
drawn plan: a well-made copy of their own notes, nothing they could not have
written themselves, and no word on whether it could work in time. Three changes,
one PR. The app does the arithmetic the planner may not — will it work, per goal,
from the ledger and the goal's real date — and the record's stop-or-change
signals, and the plan must answer both in its own words. One experiment at a time
is searched for across fixed angles, held to evidence and novelty, graded by the
person's tap and read back to the next draw by angle: a record of which kinds of
bet pay off for this person, the first half of anything that could later be
called a value network. And the agent is handed what it says it can do, in one
tap that starts it. The survival test holds for all three for the usual reason:
the verdict needs the ledger and the dates, the signals need the sends and the
call record, the experiment ledger needs verdicts over weeks — rows, not
recollection. See COPILOT.md → **Whether it can work, said first**.

**Then** — money read from the bank, not typed. Its owner asked for the thing a
person with an agent or a prompt cannot get without setting one up — and the
answer was under this document's own root cause: everything the app knew about
money was typed, so the engine had one lever. A bank statement changes that
without the cost this document charged every new sensor. "Widening the sensor is
months of collection before anything ranks differently" is true of a calendar
and false of a statement, which arrives with a year of history on day one. So:
upload a statement (CSV, OFX, a PDF or a screenshot), and runway, who pays, what
repeats and how long the cash lasts are counted off it; a client's deposit
becomes a win joined to the ledger; the plan is shown the lines and may cite
them. It passes the survival test on the joins, not the reading: a chat can read
one pasted statement once, and a harness could be set up to parse one, but
neither keeps a deduplicated, balance-checked ledger across months, attributed
by the person to clients, their job and their own accounts, and joined to the
messages that earned it. What a model reads is held to the statement's own
arithmetic before it counts; a role is the person's tap, never inferred. And
the sensors are one list now — **Records** on You — so a calendar, a CV or a
bank link is an entry and a sheet, not a new screen. See COPILOT.md → **Money,
read from the bank, not typed**.

**Then** — Work as the business, judged. Its owner's verdict on the tab that came
back beside the Path: stale, the path to money generic, the team too heavy for a
status, Build with Claude better as a box for handing work over. The want was the
lean playbook — the proven system and how it connects, assets, experiments,
suggestions that pay — run by an app that suggests, works and asks only when it
must, unlike a chat that has to be prompted. The answer kept the one thing every
rejected redraft lacked, a single spine: the business as a chain (who buys, how
they hear, how they say yes, what they pay, how you deliver), each part a bet
with a state by the app's own thresholds, the weak link open with what would move
it, the agents placed on the part they run, and what was built listed by who made
it. "Proven" is three paid at the person's price, which needed one change below
the screen: the funnel now keeps every win's amount, because a count could not
tell two one-dollar tests from two sales. It passes the survival test for the
usual reason — a harness can write a business model canvas; "six meetings, two
paid, none at your $150, so the weak link is the price" needs the ledger. What it
deliberately does not do: build the asset in the app (the worker or a chat does —
see **What is deliberately not built**), or let an agent act past `read`
unapproved. See COPILOT.md → **Proof**, which it became part of.

**Then** — the Lab, one bet at a time. Its owner asked whether this could be the
toolkit for someone who has just read The Lean Startup, then which other books
fit that founder and what the ideal tab for them would be. The honest answer to
the first was not yet: the book starts from assumptions bet on against a line
set in advance, and the app started from an offer already being sold. So a sixth
tab, which answers what the founder does not know on Monday — which play, on
which part, and did it work — and nothing else: a bet with a pass line written
before it starts and read off the rows after, plays from ten books each with a
count the app can take, The Mom Test's conversation log, runway counted in bets,
and pivot or persevere every two weeks with the last answer read back. What the
brief ruled out stays out: book summaries, canvases, daily quotas. It passes the
survival test for the usual reason — a chat can explain The Mom Test; it cannot
read two weeks of your sends and payments and say a guarantee moved nothing at
your price. Nobody marks a bet passed, for the reason a worker cannot mark its
own homework. See COPILOT.md → **Proof**, which it became part of.

**Then** — Proof, the two as one. Work said which part of the business was weak
and the Lab ran the bet on it; its owner found two tabs asking one question in two
places, and asked for one in their place — for a business that does not sell by
outreach as much as one that does, powered by a model so it is not the same tab
every time, with clean panels, the assets as things with versions, who made each
and the bet that produced it, and the history in one place. The rule that held it
together is the app's oldest one at a new layer: a model proposes, the rows judge.
A model writes three ideas for a bet from this business's own record, and drafts
an asset; each is held to what the person gave it before it is kept — a count the
business can keep, no number they never said, no link they did not give — and
neither decides anything. The verdict is the chain's rule, a bet passes on its
count, and a drafted offer is not the offer until the person makes it theirs. How
buyers find you is now a setting, because "two replies in twenty sends" is a rule
about outreach: a shop whose buyers walk in is read through the conversations,
sales and counts it logs, and the app says when it read the channel rather than
being told it. The history is not a new record but a join of the ones there were:
bets and how each ended, decisions, commitments, versions, projects, sales. It
passes the survival test on the joins again — a chat can write a landing page,
and it cannot say which version was in use when the enquiries came, under which
bet, and that the one before it did not pass. Drafting stays text from the
person's own words, kept and judged here; building is still exported (see **What
is deliberately not built**). See COPILOT.md → **Proof**.

**Then** — the people around the money. Its owner brought an argument about
networking as information acquisition: alone, a founder's bottleneck is finding
out, and the people close to the money — buyers, people who sell to them, people
who run the work, people already earning from them, people who know them — know
what a stranger cannot learn. What changed is small on purpose. A conversation
says in one tap who it was with, and only a buyer counts as one: who-buys had
been counting every conversation, a supplier's too. An introduction offered is
perishable work, so it waits on the Path from the next day until a conversation
is logged through it or the person says how it went, and lapses off after a
month rather than nag. What people said, in their words, goes to the model that
writes ideas and drafts — the person's own rows, so a number in them passes the
check that refuses invented ones. One play joins the books: five people close to
the money in a week, judged as The Mom Test judges, by what they committed to.
Declined: a file on every person, a weekly quota, and anything that messages
people for the user (invariant 4). It passes the survival test on the join — a
chat can say talk to suppliers; it cannot see that every conversation this month
was with a buyer, or that the introduction Mara offered six days ago still waits.
See COPILOT.md → **Proof**, conversations.

**Then** — Claude, connected. Its owner asked for a voice assistant to talk
ideas and moves over with, "like talking to a person". That half is Claude's,
given away and better than this app would build it, so it was not built here;
what Claude could not do was know the business, and the copy-for-Claude export
answered that with a paste that went stale the moment it was made. So the record
became a connector: the address under You → Claude, added in Claude once, and
Claude reads the offer, the goals, the plan, the chain part by part, the bets
and the conversations in their words whenever a conversation needs them —
counted by the screens' own code, so it reads the numbers the Path shows. It
only reads. There is no write tool, and Claude is told it cannot save anything
and must not say it did; writing will come with its own scope and its own
consent, not by widening this one. Signing in is Claude's OAuth as Anthropic
writes it, with no table: a code from the app where the laptop is not signed in,
every read listed on the connection, and a disconnect that stops the next call.
It passes the survival test the way the export did: the agent that talks better
than this app is the reason to hand it the rows it never collected. See
COPILOT.md → **Claude, connected**.

**Then** — asked out loud. Its owner wanted the mic to be something to talk to.
The half that is a conversation is Claude's; the half that is a question about
the record — how much went out this week, how the bet is going, what to do
next — is a count, and this app is the one place it can be counted. So the mic
answers those, out loud, and nothing else: a spoken question is matched to a
fixed list (by the app's rules, or by a model that may only say which question
it was), counted from the same rows the screens count, and read back with the
phone's own voice. The days are said in the answer, and when the rows do not
reach them the answer says what it counted instead. A question that needs
judgement is said to be one, and goes to Claude with the record. It passes the
survival test on the rows: a chat with memory can hear "how much did I spend on
coffee this week"; it cannot open the book. See COPILOT.md → **Ask your own
record**, asked out loud.

**Then** — the mic, sorting. It understood money and questions: "coffee 130"
opened the book filled in, a question was answered, and anything else said into
it was read as a move. The ask that connected Claude, an assistant to talk to
about ideas, moves and what changed, had a part only this app can do: the
record. So that is what the mic became: say what happened, and the sheet for it
opens filled in — a conversation and who it was with, a sale, a meeting, a
change to the offer, a note for the plan, money as before. A model sorts and
copies; it never answers. Every detail it copies is held to the words, the day
is the app's own reading, a note stays in the person's words, and nothing is
kept until their tap. Money said like money and a question the app can count
wait on no model, and without one the app's rules sort what they can and ask
about the rest. It passes the survival test on the rows: a chat can hear "Pia
paid me 150 yesterday"; it cannot put it on yesterday, against the bet, the goal
and the price. See COPILOT.md → **Said, and sorted**.

---

**Then** — the chat ends in a test. Its owner asked whether Proof could be where
they go for ideas and validation, since asking Claude or Grok whether an idea looks
right is already the habit — and whether that was too risky, because anyone can ask
Claude for ideas. The read of the market, from a handful of searches in October
2026, was that the opinion half is a free product several times over: validators
that return a report or a score, Claude skills that do it in a chat, and the one
study of AI advice on decisions that turned up (arXiv 2607.28133, abstract only,
not about startups) found it moved people off their starting position despite
being measurably sycophantic. So there is no ground there to take and none to
defend. What no chat can do is count: *will people want it* is a question about a
market, and the only honest answer is contact with it, which this app owns the
channel for — the pool, the sends, the replies, the bank. Three small changes, none
of them a better opinion. A reply shared from either app opens the bet sheet (the
share target already declared text, and refused anything without a file), with the
chat's words as the play and the belief left to the person. The card of a running
bet shows the funnel since it began, because the one bet in its owner's record was
called off the next day with every step on the way to the sale already counted. And
an idea waits on a shelf with its test written, and with no test it does not get
on. It passes the survival test on the joins, as the rest do: a chat with memory
can keep a list of ideas; it cannot say which of them has a line, which one the
sends are being counted against, or that the last two did not pass. What it does
not do is score the idea (above), or let the chat's words become the person's
belief — or reach a model, which would read them as the person's. See COPILOT.md →
**Proof**.

Sources, as of this revision: [validators compared](https://preuve.ai/blog/best-startup-validation-tools-2026)
(a competitor's own ranking, used for names and prices only) ·
[AI Sycophancy and Decisions](https://arxiv.org/pdf/2607.28133)

**Then — Proof that does the next step, not only reports it.** Its owner, looking
at Proof on day three of a bet, asked how to make it feel like a co-founder
rather than a dashboard: something that, when they are stuck, finds the work and
moves it forward — building, sharing, making money. Their own record was the
brief. The bet was ten conversations with people starting out, at "0 of 10", and
nothing in the app could find one such person. How they hear was the weak link,
with a count link nothing posted to and a landing page that was text in a sheet.
And two days after the pivot, Maps still searched for exterminators every night
and 35 drafts to them had been rewritten from the new offer. Three changes, each
the step the screen was pointing at and not taking, and none of them a better
opinion. **People who said it**: a conversation bet finds public posts where
somebody says its problem, in their own words with the link, to answer by hand —
the app writes to nobody, and the bet counts how many of the people it found
became conversations. **Your page, online**: a kept landing page goes up at one
address in one tap, with one button to the person's own channel, and counts opens
and taps; how they hear is measured from the first open. **What a pivot left
behind**: the old buyers' businesses, drafts and searches, set aside or kept by a
tap, never by the app. Each passes the survival test on a join, not on the act:
a harness can run a search, host a page and delete a list; it cannot say which
posts became conversations under which bet, which version of the page was up when
it was opened, or which drafts were written for the buyers the person pivoted
away from. What was declined: sending to the people found (invariant 4 — a
harness holding their own account does that better, and the app's job is the
count), a page builder or any page with more than the version's words and one
button (a host for anybody's links on this app's address is a liability, not a
feature), and anything done for the person: the pivot asks, the search is a tap.
See COPILOT.md → **Proof**: People who said it, Your page, online, and What a
pivot on who buys left behind.

**Then — Engine, step first.** Its owner asked for a review of Proof as an
entrepreneur would meet it, and whether it earns a place beside Claude. The honest
answer was in two halves. What a chat cannot do held: a test written before it
starts and counted from rows, work done unprompted, a join of which version was up
when. What did not: the tab opened on a report, carried a vocabulary of bets, pass
lines, chains and shelves for somebody with two months of runway, asked for a
five-field log after every conversation in an app that had written 380 drafts for
27 sent, and gave no word on whether a two-week bet could pay for the goal beside
it. So: the tab opens on the one step, read off the rows, with the verdict one tap
under it; the people a bet found are their own card, and one tap on how a
conversation ended logs it; and a bet that does not pay says so against the goal
that does, with the way to what pays one tap away. Claude stays where it is better
— thinking, writing, advice — with the same record handed to it by one tap (Ask
Claude) or read live over the connector. The tab is renamed **Engine**, because it
is the five-part machine that makes the money and the weak part to tune, and
because "Proof" described a verdict where the tab now leads with the act. What was
declined: a score of how likely the bet is to work (invariant 2: there is no such
number), choosing the step with a model (the step is a rule; a model that picks
what to do is the morning brief, which a harness does better), and logging on the
person's behalf (the conversation is theirs to say how it ended). It passes the
survival test as before, on the rows the step is read from and the goal it is read
against. See COPILOT.md → **Proof**: The next step first.

**Then — Engine, one thing per screen.** Its owner asked what the tab would be if
only what no other tab can show deserved a place. Path already says what to do
today, Swipe holds outreach, Money the runway and the bank, You the offer and the
goals; Engine had been repeating each of them as a line (the offer, the runway in
bets, what a bet's win pays toward) and carrying a long page of assets, history and
agents above the one thing it owns. So it is cut to what only it has: the step, the
verdict under it, the people a bet found, the bet and its count, and the pass
line. How the bet is counted, the play and the work for it are one tap under the
play's name. The rest — conversations, assets, history, projects, agents — is one
short list of links, kept because no other tab has those sheets and a dropped row
would be a sheet nobody can open. The one asset that is a gap stays above it with
its button. Nothing was added; the chat-beside-it argument is unchanged.

**Then — Engine, the engine room.** Its owner asked for the tab a startup could be
seen being built in: how the AI makes money for them, what it is working on, what
it has done, and what only they can do or must approve — with a want that looks
past this year's software, to newer models, people taken on for a part and
machines doing physical work, a startup built by a workforce with its owner
steering. A sixth tab was built first, a command centre of four lists and an
order line, and was rejected the same day: lists beside the tab they should have
replaced, and nothing in them anyone else would ship. The redraw kept what only
Engine had — the chain, judged by the rows — and made it the screen instead of
five dots under the step. The engine is one dark card: the count that proves the
business drawn big, the five parts in a row lit through every part that works up
to the one that does not, and the crew working them, a face each. A part is
tapped open in place; the move sits on the part it moves; what the engine has
built is its record. The crew is described by kind and authority rather than by
today's five agents, so a person or a machine is a worker the screen can already
draw — and none is shown or offered until a row says one exists (invariant 7),
because the seam they would come through is the commission (an authority ring,
work handed out, events read back), not a new screen. It passes the survival test
the way the chain always did: a harness can run agents and list what they did;
"three agents at work, the Researcher stopped, and the weakest part is how they
hear, with nothing past it testable until it works" needs the ledger and the rule.
Declined: a chat with the crew (Claude has the record and is better at talk), a
score of how automated the business is (no row measures it, invariant 2), and any
worker that acts past `read` without the person's tap.

**Then — the work layer: the app as principal, the workers as hands.** Its owner
asked how agents should come into the app so that it gets more done as newer ones
arrive — vertical agents, n8n, one LangGraph, a Claude or Grok connector with
automations — for the most upside. The answer taken was that none of them is the
architecture. The app is the principal: it holds the mandate, the ring, the
record and the judging, and any of them is a pair of hands behind the contract
the commission already was. Their own Projects sheet showed that contract
leaking first. "Draft one reusable reply", a writing job, went to a browsing
agent, which tried to send it; a guesthouse search under Research and draft
planned "proceed toward a booking confirmation" as its own next step; and a done
was the worker's word, because nothing in the app could tell a list whose links
open from one whose links do not. Each is now closed in the app, for every
worker, by the same code: writing in one model call held to the draft rules,
every step held to the ring, every done checked for the count, the links and the
dates before it may close. Then the hands: a registry in place of one address; a
Claude agent per job with the app's own checks as its rubric and a dollar cap
from the minutes granted; each worker's record counted from the app's rows,
never its reports; the person's own accounts connected through their own consent
screens into a vault the app never reads, each message from one its own OK; and
research already said yes to, done again on a schedule. It passes the survival
test on the record, not the agent: a harness runs agents better than this app
would, and none can say which of a worker's jobs passed a check the worker did
not write, or what it was allowed to do when it did it. Declined: a step runner
in the app (running is what the workers are for), a standing grant to contact
anyone (a repeat is research only, and every message from an account is asked
for), a worker's own word on whether it finished (invariant 10, now with a check
behind it), and a worker shown or offered before one is registered (invariant
7). See COPILOT.md → **The work layer**.

**Then — a bet starts with its plan.** Its owner asked what one thing would finish
Engine, after asking whether a bet is not already a project approved with its plan.
In shape it was; what decides each is not. A project is done when its work passes
the app's checks, and a bet passes when the world's count reaches its line — and
the most useful thing the app can say is that every step was done and nobody
bought, which is gone the moment finishing a plan can pass a bet. What was missing
was the plan itself. A bet was a belief and a line; the work for it was a box that
handed one project at a time to the agent; and the owner's record that week was a
conversation bet at 0 of 10 on day nine beside four finished projects, none for it.
So one Start now starts the bet and its plan: the crew's steps — the Scout finding
people who said the problem, the Writer drafting the play's asset or writing its
questions, the Researcher looking things up — and yours, answering people from your
own account, putting the page online, saying how each conversation ended. Every
step's state is read from rows; the crew's part starts with the tap and is taken up
every night until the bet's last day; a failure is said on the step with "Try
again"; and the plan is said, on the card and to Claude, to be the work and not the
verdict. It passes the survival test on the join: a harness can run three agents
when a bet starts; it cannot say that the Writer's questions passed a check it did
not write, that four of the six people the Scout found were set aside unanswered,
and that the bet still stands at 0 of 3 — which is what tells a belief that failed
from one that was never tested. Declined: a model choosing the steps (which work a
play needs is a rule, and a model picking what to do is the morning brief), a step
the crew may tick itself, and any step that sends, posts or spends — answering
people stays yours (invariant 4). See COPILOT.md → **A bet starts with its plan**.

**Then — one bet, researched.** Its owner, looking at the tab with no bet running,
asked whether typing a bet or reading a list of ideas was the product, against a
mockup whose Planner picked today's move; then asked how ideas drawn from the
record alone could ever know what works in the world. Both were fair. The list —
three ideas, six plays, your own — was a reading assignment where a decision was
wanted; and "use only what you are told" kept every idea inside what had already
been tried. So the card now offers one bet with its line set and the plan that
starts with it, one tap to start it as it stands, the rest behind "Show other
bets"; and before ideas are written, two web searches find what others selling the
same thing did, the model cites those pages by number, and each idea says how it
would work and what a fail would say. The record still holds the business's facts
and the rows still judge; a page is a reason to try something, never evidence it
worked here, and an idea with a page behind it ranks above one from the model's
memory (invariant 3). It passes the survival test on the join, not the advice: a
chat can suggest a playbook; it cannot start it in one tap against a line set
before it, cite the pages, and grade it from rows. Declined again, narrowed: a
second model call choosing the move — which bet comes first is a rule over the
order the model already wrote its ideas in. Not yet: "this play passed for 4 of
11 businesses like yours", which needs many accounts' bets and is the one ranking
input nobody else has. See COPILOT.md → **One bet, not a list** and **Researched
ideas**.

**Then — read again.** Its owner's next screens showed the one bet as a United
States loan program's counselors offered to a founder in Manila, two of the three
ideas as one idea, "you would be testing" over a claim the play did not test, and
two screens of reasons before Start; asked what the highest leverage was, the
answer was the ideas themselves, then a card that gets out of the way. So the
writer is told where the business is, writes six with the cause each works
through and the claim each tests, and a second call reads them as a skeptical
operator before three are kept — one per cause, so a fail of one teaches
something the others cannot. The card is the play, the claim it tests with its
line, and Start; the reasons and the plan are a tap down. The claim is a model's
sentence the person adopts by starting the bet, held to rules that keep a view of
the business out of it — no number, nobody addressed — shown before the tap and
rewritable, because a bet filed under a claim it never tested corrupts the record
the next ideas read (invariant 12, at the level of the bet). The decline above
stands: the second call only sets aside, and which bet comes first is still a rule
over the writer's order. It passes the survival test on the join: a chat can
critique a list of ideas; it cannot check them against the bets this business
already failed and the place it is in, file the one started under the claim it
tests, and grade it from rows. Not yet: the review reading the pages themselves
rather than a sentence from each, and ideas ranked by what passed for businesses
like this one. See COPILOT.md → **Read again**.

**Then — three tabs: Decide, System, Money.** Its owner asked what to build so that
the app survives agents that plan, research and draft better every month, with less
asked of the person and the app complementary to Claude and Grok rather than beside
them. The answer taken was the one this document had left open as its cheapest
large experiment: an approval screen over what the agents produce, and the record
they read. The day's work had drifted over three screens — the call, the move and
"Needs you" on Path; the bet's move and the people it found on Engine; the
businesses on Swipe — and the owner's own counts were the case against the one
built to plan the day: of the calls carried out none moved the number it named, and
27 were never done. So Path went, and its call and asks became cards in one deck,
**Decide**, ahead of the businesses: right does it, left puts it off, warm first,
the badge counting only what waits on the person. Engine became **System**: the
part a bet is on shows the bet as the workflow on trial, each step with who runs it
and what it has produced and the one the count stopped at marked, and under it every
workflow tried with how it ended — the owner's record was four of five bets called
off within a day, a test that never ran, and the list now says so. You moved to the
header. It passes the survival test on the join, not the layout: a harness can list
what is waiting on you; it cannot hold a call to its own buttons because the answer
grades it, deal a post the bet found beside the count it moves, or say which step of
a workflow the rows stopped at. Declined: a swipe that answers the call (a gesture
that cheap would grade it wrong), a card per draft when the drafts are the pile, a
badge counting strangers, and a screen for the plan — it is still drawn, the call is
still picked from it, and Claude reads it over the connector, but a chat with the
record draws it as well as a screen here would. Not yet: Claude and Grok adding to
the pile on their own — the connector proposes a conversation or a test, and a
message to queue would be the next tool — and a workflow that passed kept running as
the part's standard. See COPILOT.md → **Decide, System, Money**.

**Then — Decide, the second pass: why, and by voice, not a chat.** Its owner asked
whether the app needed a quick chat — an AI co-founder to talk next moves through
with. Declined, on this document's own test: an open chat is the thing every
harness does better, on ground with no edge for this app, and the moment it
answers "what should I do?" it is a second planner beside the one already being
read. What only this app has is the pile — rows that wait on the person — so the
two built were about the pile: **every card says why it is there**, from the rule
that dealt it and the rows behind it, read aloud when asked ("why this one?"), and
**the pile walked through by voice**, read card by card and answered with the
deck's own answers — where a spoken "I did it" may grade the call because, unlike
a swipe, it is deliberate. A third, a chat about the record with the way back into
it, stays Claude's, over the connector. The same pass fixed what its owner felt as
repetition (a card put off came back on every return to the tab — the pile's order
lived in the component), put every decision ahead of the bet's posts, gave the
pile chips by focus, moved what broke from a banner over every card to a card of
its own, and dealt money in from somebody unnamed as a card, since a client's
payment is a sale nobody opened the Bank sheet to record. See COPILOT.md →
**Decide, the second pass**.

---

## Where it actually stands

Honest scoring against the "control loop" this is aiming at:

| Layer | State |
| --- | --- |
| Reality ingestion | **~30%** — Maps supply, manual notes, and bank statements read into rows (CSV, OFX, PDF, screenshot), which replace typed cash and burn. No bank link yet. Calendar is a button that does nothing. |
| State model | **~60%** — goals, capacity, runway from the bank, named cash obligations, who pays (named by the person), decisions, outcomes. Missing: projects, people. |
| Leverage engine | **~45%** — `scoreOpportunity` is a real, transparent formula, and there is now one decision a day. But it can only rank opportunities, because they are the only domain observed. |
| Execution | **~70%** — draft → approve → deep link → day-3 follow-up. Missing: calendar blocks, documents, workflows. |
| Verification | **~65%** — six outcome kinds, reply reconciliation, a funnel that flags work done outside it, decisions graded on a named metric. Nothing proactively asks. |
| Learning | **~60%** — type affinity, outcome affinity, and now the decision-outcome record with topic grouping. |

**The root cause of "it only ever advises outreach" is one sensor, not the UI.**
Everything observed is outbound supply, so the engine has one lever. The
cheapest fix that changes this is **named cash obligations** — expected inflows
and outflows with dates, entered by hand, no integration — which turns runway
from a number into a forecast and makes "collect the deposit" rankable against
"send ten messages". Calendar second. Delivery/projects third. *Since
20260929:* money is read off bank statements, so cash and burn are the bank's
and not a guess — the first sensor that arrives with its own history.

That ordering still passes the revised survival test — each one is rows nobody
else collected — but it now competes with the harness question above, and loses
on cost. Widening the sensor is months of collection before anything ranks
differently. Exposing what is *already* collected to an agent the user is
running anyway is an MCP server over routes that exist. Do the cheap one first.

Note that the one-line thesis survived the revision unchanged. "Infrastructure"
was the right word before there was a reason for it; it now describes the
direction better than "copilot" does.

---

## Open, and honest

- **Whether anybody asks for the money.** Today puts a name and a message on the gap.
  The counts to watch: cards where WhatsApp was opened (`today_asked`) against days
  the app said short, and debts paid in the week after. If it says short and nobody is
  asked, it is a better-drawn worry.
- **Whether it is anyone's problem but its owner's.** Nobody else has used it. Five
  Filipino freelancers logging a balance and a bill would say more than another screen.
- **Two promises on one app.** The Pricing page still sells matches ("Find the work.
  Not the leads."), and the first run promises rent. One of them has to move.
- **Whether a plan turns into the count.** The plan makes the crew's work and
  yours visible beside the count, which is the point and the risk: a card of
  green ticks can feel like progress at 0 of 10. The counts to watch, per bet:
  people the Scout found against people talked to, and crew steps done against
  the count's own movement. If the plan fills and the count does not move, the
  plan made the bet look busy — the same failure the people search was warned
  about — and the debrief that reads both should say which side was short.
- **Whether the hands deliver.** No Claude agent session and no connected
  account has run against the live API yet; the whole work layer has only met
  stand-ins. The count to watch is on the crew sheet: each worker's jobs done
  out of handed, and sent back, from the app's own rows. If the agent is sent
  back as often as the n8n flow, the comparison (`COPILOT_COMPARE`) shows it,
  and the cheaper one should keep the work.
- **Whether a verdict changes what gets built.** Work now says which part of the
  business is the weak link and offers the work that would move it. If the parts it
  names are the ones projects get handed over for, and the states move after, the
  chain is doing its job; if the projects stay personal errands beside it, it is a
  better-drawn report. The count to watch is projects written from a part's move.
- **Swipe, not Matches.** The deck came back as a sixth tab (COPILOT.md →
  **Swipe**), because 57 of 76 drafts sat unsent and its owner named why: too
  little on each card, a message that was not written for them, numbers that were
  not on WhatsApp. What changed from the deck that was folded away is what "yes"
  is — the send, with the message on the card — not the gesture. After a release
  side by side its owner kept the deck and dropped the list; who is waiting and
  who replied moved into a sheet off the deck. Still open: whether it moves sends
  per session. If swiping goes up and sending does not, the deck made the app
  feel better and changed nothing, and that is the number to watch.
- **The loop has never closed end to end.** Zero messages sent from the app.
  Until one goes out and one reply comes back, everything downstream is
  speculation. This is the highest-value thing anyone can do, and it is not a
  feature.
- **The cron fires now, and the agent behind it never ran.** A Coolify scheduled
  task running `scripts/copilot-cron.mjs` reached `200 in 220.7s — 2/2 profiles
  ok`. But every `daily_brief | llm` row in `copilot_agent_runs` was `error`,
  aborted at exactly 30.0s by this codebase's own timeout, so every brief anyone
  has read was the deterministic starter. Fixed by giving the cron a budget
  separate from the interactive one; the lesson worth keeping is that a
  capability can be fully built, fully deployed, logging success at the top
  level, and dead one layer down. Check `copilot_agent_runs.status` before
  believing any claim in this file.
- **No external user.** "Me first, clients later" was the right call; whether
  "later" is real is unanswered. Five conversations would answer it.
- **No completed Stripe checkout, ever.** The billing layer is untested against
  a live card.
- **Unknown: WhatsApp deliverability at volume.** The whole "from you" mechanic
  assumes deep-link outreach to strangers does not get numbers flagged. If it
  does, the core loop is unshippable. Existential and cheap to research.
- **Unknown: supply unit economics.** Pro promises 400 matches/month, Operator
  2,000. Apify cost per *inserted* match is not measured against those prices.
- **Unknown: whether people will give an app their bank statement.** The whole
  money read rests on it. Uploads are the low-trust path (read in memory, the
  file never kept, a typed DELETE removes every row); a bank link would be the
  high-trust one and does not exist yet. Five uploads from people who are not
  the owner would answer it.
- **Whether the engine is read or only admired.** The engine room is drawn to be
  understood at a glance; the count to watch is whether parts get tapped open and
  the move on them taken, against visits that end on the engine card. If the card
  is looked at and nothing below it is touched, it is a better-drawn verdict, and
  the step-first layout it replaced was the more useful one.
- **Whether the people found become conversations.** A conversation bet now
  finds public posts where somebody says its problem. The count to watch is
  posts talked to against posts found, per bet: if the cards fill and nobody is
  talked to, the search made the bet look busy and changed nothing, and it should
  go. Likewise the page: opens against taps, and taps against the conversations
  and sign-ups that follow. Nobody but its owner has tried either.
- **Whether the chat ends in the app.** The shelf, the share and the reading rest
  on one guess: that a habit of asking a chat for ideas can be made to end in a
  started test instead of an opinion. The counts to watch are bets started from the
  shelf or from a shared reply against ideas asked for and never written down, and
  whether a bet is still running on day three now that day one has a reading. If
  the shelf fills and nothing leaves it, it is a better-drawn backlog, and the cap
  of ten was the right instinct. Nobody but its owner has tried it.
- **Unknown: whether the surface is worth keeping at all.** If the harness
  argument above is right, Today's brief, insight, lesson and nudges are dead
  weight, and the send queue is the only screen worth defending. Decide is the
  nearest this app has come to a copilot that is an MCP server plus one approval
  screen: every decision and every send is one pile. Whether that is the product
  is still untested on anyone but its owner.
- **Whether one deck gets answered.** Decide is filled by what ran overnight and
  what the chats proposed, and judged by what leaves it answered rather than put
  off. The counts to watch: cards answered against cards put off per session,
  and sends per session, as Swipe always was. If the pile grows and "later" is
  the commonest answer, it is a better-drawn inbox, and the decisions belong back
  beside the work they are about. Later is kept for the day now, so "Go through
  them again" being tapped is itself the count: a pile that is only ever gone
  through twice is being sorted, not answered.
- **Whether anyone walks through it by voice.** The walk is built for a commute
  and a kitchen; if nobody starts it twice, the why lines on the cards were the
  part worth keeping, and the walk is a feature to take out rather than polish.
- **Unknown: whether the moat is operational or imaginary.** "They cannot
  maintain a deduped pool under a budget" is an assertion about effort, not
  about capability. If a Hermes skill plus one Apify key gets someone 80% of
  the pool, the remaining 20% is not a business. Nobody has tried to build the
  competitor to find out.
