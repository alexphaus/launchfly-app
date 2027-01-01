# Copilot

A phone app for people who work for themselves. It says days before when the
balance won't cover the next bill, by how much, and who owes them enough to fix it.

It lives at **`/copilot2`** and has three tabs, and a button to talk to it:

| Tab | What it answers |
| --- | --- |
| **Today** | Will what I have cover the next bill, and who can I ask? Three cards at most. |
| **Money** | What do I have, what do I owe, how long does it last? |
| **You** | What works for me, what am I testing, what should I stop? |

Decide and System, the tabs before these, are under You → Records and settings.

**Everything else in this repo is deprecated.** It began as Launchfly, an AI
website and store builder that nobody uses any more. That code is still here and
still builds, but it is not the product. [DEPRECATED.md](DEPRECATED.md) says
which is which.

## Where to read

- [CLAUDE.md](CLAUDE.md): how to work here, check a change and deploy it.
- [docs/COPILOT.md](docs/COPILOT.md): how it works. Read before changing it.
- [docs/DIRECTION.md](docs/DIRECTION.md): what it is for and what it will not do.
  Last revised January 2027.

## Run it

Node 22, and an `.env.local` with the keys.

```bash
npm install
npm run dev   # then open http://localhost:3000/copilot2
```

Those keys reach the real database: see CLAUDE.md before testing anything that saves.
