# What is in use, and what is not

The product is the Copilot at `/copilot2`. The rest is **Launchfly**, deprecated
in January 2027: nobody uses it. It is kept on purpose, for now.

- **Do not** build on deprecated code, copy its patterns, fix it in passing, or
  take goals from it.
- **Do not** delete it without the owner saying so.
- It still has to compile: `npx tsc --noEmit` and `npm run build` cover the whole
  repo.

## In use

| Path | What |
| --- | --- |
| `src/app/copilot2/` | The app's pages |
| `src/app/copilot/_components/`, `src/app/copilot/copilot.css` | **Its screens and styles.** The folder name is historical; this is live code |
| `src/app/api/copilot/` | Its API |
| `src/lib/copilot/` | Its logic |
| `src/app/p/[code]/` | The public page a bet puts online |
| `src/app/.well-known/` | Sign-in details for the Claude connector |
| `src/app/layout.tsx`, `src/app/globals.css` | Shared by every page |
| `middleware.ts` | Runs on every page. It lets `/copilot2` and `/p` through on any host and sends other paths to Launchfly's customer sites |
| `src/lib/apify.ts`, `evolution.ts`, `ultramsg.ts`, `whatsapp-provider.ts`, `payments/stripe.ts` | Written for Launchfly, **used by the Copilot**. Check both before changing |
| `public/lifeos/`, `public/copilot/`, `public/sw.js` | Icons and the service worker |
| `supabase/migrations/*copilot*` | Its schema |
| `scripts/copilot-*`, `scripts/managed/`, `scripts/n8n/`, `scripts/tests/copilot-core.test.ts`, `scripts/sql/copilot-schema-check.sql` | Its scripts and tests |
| `docs/COPILOT*.md`, `docs/DIRECTION.md`, `docs/n8n/` | Its docs |
| `cloudflare/`, `wrangler.jsonc`, `vercel.json`, `next.config.ts` | Hosting |

## Older front doors to the same app

`src/app/copilot/` (its pages, not `_components`) and `src/app/lifeos/` open
earlier layouts of the Copilot. New work goes to `/copilot2`. Changing
`_components` changes these too.

## Deprecated

| Path | What it was |
| --- | --- |
| Every other folder in `src/app/` and `src/app/api/` | Launchfly's pages, webhooks and jobs |
| Every other file in `src/lib/` | Agents, receptionist, social selling, automations |
| `src/components/`, `src/core/`, `src/hooks/`, `src/offers/`, `src/scripts/` | Launchfly only |
| Loose `.js`, `.mjs`, `.cjs`, `.ts`, `.sql` and `.sh` files in the repo root | One-off scripts. **Do not run them**: many write to the real database or message people |
| Other files in `scripts/`, and the other `supabase/migrations/` | Launchfly's |
| `db/`, `sql/`, `data/`, `templates/`, `old_files/`, `landing pages/` | Old schema, drafts and page designs |
| The other files in `public/` | Launchfly's landing pages |
| `docs/deprecated-launchfly/` | Its plans and setup guides |
| `design-proposal/` | A September 2026 proposal for the Copilot's tabs, superseded by the three it has |

Root files that are **not** old scripts: `middleware.ts`, `next.config.ts`,
`open-next.config.ts`, `postcss.config.mjs` and the other config files.

**The database is shared.** The Copilot reads some of Launchfly's tables
(`hunter_prospects`, `chat_history`, `sales`), so an old table is not necessarily an unused one.
