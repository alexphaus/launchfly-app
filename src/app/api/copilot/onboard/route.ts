import { NextResponse, after } from 'next/server';
import { countOwnSignup } from '@/lib/copilot/ownsignal';
import { describeDbError, todayIso } from '@/lib/copilot/db';
import { parseMoneyStart } from '@/lib/copilot/money/start';
import { startWithMoney } from '@/lib/copilot/moneystart';
import { completeOnboarding, parseOnboarding } from '@/lib/copilot/onboarding';
import { setSessionCookie } from '@/lib/copilot/session';
import { NO_STORE, fail, readJson } from '@/lib/copilot/http';
import { clientIp, rateLimit } from '@/lib/copilot/limits';
import { currentProfileId } from '@/lib/copilot/session';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(req: Request) {
  // A device that already has a copilot must not create a second one by accident.
  if (await currentProfileId()) return fail('This device already has a copilot. Use "Forget device" first.', 409);
  // Each onboarding runs supply and a brief, so it is rate limited per network.
  const rl = await rateLimit(`onboard:ip:${clientIp(req)}`, 5, 60 * 60);
  if (!rl.ok) return fail('Too many sign-ups from this network. Try again in an hour.', 429);
  // Two first runs, one door: /copilot2 asks for a balance, a bill and who owes
  // them (moneystart.ts); the older shells ask for a goal and an offer.
  let run: () => Promise<{ pid: string; missed: string[] }>;
  try {
    const body = (await readJson(req)) as { start?: unknown } | null;
    if (body?.start === 'money') {
      const input = parseMoneyStart(body, todayIso);
      run = () => startWithMoney(input);
    } else {
      const input = parseOnboarding(body);
      run = async () => ({ pid: await completeOnboarding(input), missed: [] });
    }
  } catch (e) { return fail(e instanceof Error ? e.message : 'Invalid input'); }
  try {
    const { pid, missed } = await run();
    // A sign-up on the operator's own count link, when the app is what they sell
    // (ownsignal.ts). After the answer: a new account never waits on it. A link
    // that is set and wrong is named on /api/copilot/health, where the operator
    // looks, and logged here with the account it missed.
    after(async () => {
      await countOwnSignup(pid).catch((e: unknown) => console.error(`[copilot/onboard] own count link missed account ${pid}:`, e instanceof Error ? e.message : e));
    });
    const res = NextResponse.json({ ok: true, profileId: pid, missed }, { headers: NO_STORE });
    setSessionCookie(res, pid);
    return res;
  } catch (e) {
    console.error('[copilot] onboarding failed', e);
    return fail(describeDbError(e, 'Could not create your copilot.'), 500);
  }
}
