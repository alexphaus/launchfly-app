# Copilot

A phone app for people who work for themselves. It decides the next move with
the work already done, tests what sells, and shows how long the money lasts.

It lives at **`/copilot2`** and has three tabs, with You behind the avatar:

| Tab | What it answers |
| --- | --- |
| **Decide** | What needs a decision from me now? One card at a time. |
| **System** | What am I testing, and is it working? |
| **Money** | What do I have, what do I owe, how long does it last? |

**Everything else in this repo is deprecated.** It began as Launchfly, an AI
website and store builder that nobody uses any more. That code is still here and
still builds, but it is not the product. [DEPRECATED.md](DEPRECATED.md) says
which is which.

## Where to read

- [CLAUDE.md](CLAUDE.md): how to work here, check a change and deploy it.
- [docs/COPILOT.md](docs/COPILOT.md): how it works. Read before changing it.
- [docs/DIRECTION.md](docs/DIRECTION.md): what it is for and what it will not do.
  Last revised September 2026.

## Run it

Node 22, and an `.env.local` with the keys.

```bash
npm install
npm run dev   # then open http://localhost:3000/copilot2
```

Those keys reach the real database: see CLAUDE.md before testing anything that saves.
