// src/app/api/copilot/day/route.ts
// One tap, kept: how they slept, did they do the thing they are testing, who
// they asked. Answers with the day alone, not the whole home — it is fifty
// reads, and this is asked first thing in the morning on a phone's data.

import { todayIso } from '@/lib/copilot/db';
import { dayWrite } from '@/lib/copilot/day';
import { insertDay, loadDay } from '@/lib/copilot/daystore';
import { fail, json, profileIdOr401, readJson } from '@/lib/copilot/http';
import { getProfile } from '@/lib/copilot/store';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const auth = await profileIdOr401();
  if ('res' in auth) return auth.res;
  try {
    const profile = await getProfile(auth.pid);
    if (!profile) return fail('Not found', 404);
    // The person's day, not the server's: 7am in Manila is still yesterday in UTC.
    const today = todayIso(profile.timezone);
    const now = await loadDay(auth.pid, today);
    // Written blind, a second test could start over a running one.
    if (now.unreadable) return fail(now.unreadable, 500);
    const w = dayWrite(await readJson(req), now);
    if (!w.ok) return fail(w.error);
    await insertDay(auth.pid, w.write);
    return json({ ok: true, day: await loadDay(auth.pid, today) });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not keep that', 500);
  }
}
