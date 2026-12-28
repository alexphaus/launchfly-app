// cloudflare/worker.ts
// The Worker's entry: OpenNext's handler for requests, plus the two things it does not
// generate — the nightly cron, and room for work that outlives its response. tsc does
// not see this file: what it imports exists only after `opennextjs-cloudflare build`.
// @ts-ignore generated at build time
import app from '../.open-next/worker.js';
// @ts-ignore provided by the Workers runtime
import { DurableObject } from 'cloudflare:workers';
import { cronRequest, outlivesResponse } from './routes';

/**
 * What pdf.js (inside pdf-parse) looks for on Node and does not find here. Without it
 * every PDF statement is refused. It builds a DOMMatrix as it loads, from a native
 * module: only drawing a page uses one, and the copilot only reads text, so an empty
 * class will do. Its worker it would load from a file: the module puts itself on
 * globalThis.pdfjsWorker, where pdf.js looks first.
 */
async function readyForPdf(): Promise<void> {
  (globalThis as any).DOMMatrix ??= class DOMMatrix {};
  // @ts-ignore no types; pdf-parse's own copy, so the two versions always match
  await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
}

/**
 * One request that goes on working after its answer.
 *
 * A Worker is stopped about 30 seconds after it responds, and after() work with it: a
 * plan drawn in 75s would read "stopped" every time. An alarm may run for 15 minutes,
 * so the request runs in here and the alarm waits for what it left behind. One object
 * per request, holding nothing: when the work is done its storage is cleared.
 */
export class LongRequest extends DurableObject {
  private pending: Promise<unknown>[] = [];

  async fetch(request: Request): Promise<Response> {
    const ctx = {
      waitUntil: (p: Promise<unknown>) => { this.pending.push(p); },
      passThroughOnException: () => {},
      props: {},
    };
    // Set before the work starts, so nothing is left behind without something holding it.
    await (this as any).ctx.storage.setAlarm(Date.now() + 1000);
    this.pending.push(new Promise<void>((done) => { this.answered = done; }));
    try {
      if (new URL(request.url).pathname === '/api/copilot/money/import') await readyForPdf();
      return await app.fetch(request, (this as any).env, ctx);
    } finally {
      this.answered();
    }
  }

  private answered: () => void = () => {};

  async alarm(): Promise<void> {
    // after() can queue more while this waits, so it goes round until none is left.
    while (this.pending.length) {
      for (const r of await Promise.allSettled(this.pending.splice(0))) {
        if (r.status === 'rejected') console.error('[long-request] work after the response failed', r.reason);
      }
    }
    await (this as any).ctx.storage.deleteAll();
  }
}

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    if (outlivesResponse(request.method, new URL(request.url).pathname)) {
      return env.LONG_REQUEST.get(env.LONG_REQUEST.newUniqueId()).fetch(request);
    }
    return app.fetch(request, env, ctx);
  },

  // Called in this invocation rather than over the network: a cron has minutes to run,
  // and a request to our own address would put a proxy's timeout back in the way.
  async scheduled(controller: any, env: any, ctx: any): Promise<void> {
    const request = cronRequest(controller.cron, env);
    const { pathname } = new URL(request.url);
    const res: Response = await app.fetch(request, env, ctx);
    const body = (await res.text()).slice(0, 2000);
    if (!res.ok) throw new Error(`cron ${pathname}: ${res.status} ${body}`);
    console.log(`cron ${pathname}: ${res.status} ${body}`);
  },
};
