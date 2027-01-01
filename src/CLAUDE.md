# Most of `src/` is deprecated

The product is the Copilot at `/copilot2`. Its code is only in:

- `src/app/copilot2/`, `src/app/copilot/_components/`, `src/app/copilot/copilot.css`,
  `src/app/api/copilot/`, `src/app/p/[code]/`, `src/app/.well-known/`, `src/lib/copilot/`
- shared: `src/app/layout.tsx`, `src/app/globals.css`, and in `src/lib/`: `apify.ts`,
  `evolution.ts`, `ultramsg.ts`, `whatsapp-provider.ts`, `payments/stripe.ts`

Anything else here is Launchfly, which nobody uses. Do not build on it, copy it or
fix it in passing, and do not delete it without being asked. Details: `DEPRECATED.md`.
