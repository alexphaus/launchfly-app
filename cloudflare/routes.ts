// cloudflare/routes.ts
// What worker.ts decides about a request, kept pure so the test can hold it against
// wrangler.jsonc and the routes themselves.

/**
 * Which route each Cron Trigger in wrangler.jsonc calls. Only the copilot's nightly
 * pass: the /api/cron routes belong to the Launchfly half and are not scheduled here.
 */
export const CRON_ROUTES: Record<string, string> = {
  '0 21 * * *': '/api/copilot/cron/daily',
};

type CronEnv = { CRON_SECRET?: string; COPILOT_CRON_SECRET?: string; NEXT_PUBLIC_APP_URL?: string };

/**
 * The request a trigger stands for. Throws rather than skipping: a throw is what
 * marks the run failed under the Worker's Cron Events.
 */
export function cronRequest(cron: string, env: CronEnv): Request {
  const path = CRON_ROUTES[cron];
  if (!path) throw new Error(`cron "${cron}" has no route in cloudflare/routes.ts`);
  const secret = env.CRON_SECRET || env.COPILOT_CRON_SECRET;
  if (!secret) throw new Error(`cron ${path}: neither CRON_SECRET nor COPILOT_CRON_SECRET is set on this Worker`);
  return new Request(new URL(path, env.NEXT_PUBLIC_APP_URL || 'https://copilot.invalid'), {
    headers: { authorization: `Bearer ${secret}` },
  });
}

/** Routes that answer at once and go on working in after(): a plan, ideas, a statement, the nightly pass. */
const LONG_ROUTES = [
  /^\/api\/copilot\/commissions\/[^/]+$/,
  /^\/api\/copilot\/lab$/,
  /^\/api\/copilot\/money\/import$/,
  /^\/api\/copilot\/nightly$/,
  /^\/api\/copilot\/roadmap$/,
  /^\/api\/copilot\/workers\/claude\/webhook$/,
];

/** Does this request's work outlive its answer by more than a Worker allows (about 30 seconds)? */
export function outlivesResponse(method: string, pathname: string): boolean {
  return method === 'POST' && LONG_ROUTES.some((r) => r.test(pathname));
}
