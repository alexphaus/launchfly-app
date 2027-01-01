// src/lib/copilot/daystore.ts
// The one-tap answers in and out of copilot_events (day.ts folds them), and the
// rows "Noticed about you" is allowed to look at (noticed.ts decides).

import { copilotDb, describeDbError } from './db';
import { DAY_EVENTS, dayFromEvents, emptyDay, type DayEventRow, type DayHome, type DayWrite } from './day';
import { FOCUS_EVENT, focusFromEvents, type FocusLog } from './focus';
import { amountIn, sameBill } from './money/bills';
import { bookMoney } from './money/book';
import type { FxTable } from './money/fx';
import type { LedgerTx, Recurring } from './money/ledger';
import { noticed, type Noticed } from './noticed';

/** Two years of mornings and the tests between them. Newest first, so the cap costs the oldest answers and never today's. */
const ROWS_MAX = 900;

/**
 * The day, and every block of deep work on file beside it: the home's own list
 * of those goes back a fortnight, which is the least a pattern needs. One read
 * for both. Never throws: what could not be read is said on the screen, and
 * Today still has the money card.
 */
export async function readDay(profileId: string, today: string): Promise<{ day: DayHome; focus: FocusLog[] }> {
  const { data, error } = await copilotDb().from('copilot_events').select('id, event_type, payload, created_at')
    .eq('profile_id', profileId).in('event_type', [...DAY_EVENTS, FOCUS_EVENT])
    .order('created_at', { ascending: false }).limit(ROWS_MAX);
  if (error) return { day: emptyDay(today, describeDbError(error, 'Could not read your sleep and tests.')), focus: [] };
  const rows = (data ?? []) as Array<DayEventRow & { id: number }>;
  return { day: dayFromEvents(rows, today), focus: focusFromEvents(rows.filter((r) => r.event_type === FOCUS_EVENT)) };
}
export const loadDay = async (profileId: string, today: string): Promise<DayHome> => (await readDay(profileId, today)).day;

/** Keep one answer. Throws on failure (invariant 13): logEvent swallows its error, and a morning that said "kept" and was not is a hole nobody can see. */
export async function insertDay(profileId: string, w: DayWrite): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: w.event_type, payload: w.payload });
  if (error) throw new Error(describeDbError(error, 'Could not keep that.'));
}

/**
 * Whether the rows show a pattern worth a card. Spending is what was logged by
 * hand day to day: a bill on its date, a debt paid and the person's own
 * transfers say nothing about how they slept.
 */
export function noticedFrom(i: {
  day: DayHome; focus: FocusLog[]; txs: LedgerTx[]; recurring: Recurring[]; repeats: Record<string, string>; own: ReadonlySet<string>; fx: FxTable; currency: string; today: string;
}): Noticed | null {
  if (i.day.unreadable) return null;
  const into = amountIn(i.fx, i.currency, i.today);
  const spend: Record<string, number> = {};
  for (const t of i.txs) {
    if (t.amount >= 0 || t.on > i.today || t.owed || i.own.has(t.key) || i.repeats[t.id]) continue;
    const amount = into(-t.amount, t.currency, t.on);
    if (amount == null || i.recurring.some((r) => sameBill(r, { key: t.key, amount }))) continue;
    spend[t.on] = (spend[t.on] ?? 0) + amount;
  }
  const focus: Record<string, number> = {};
  for (const f of i.focus) focus[f.on] = (focus[f.on] ?? 0) + f.minutes;
  return noticed({ sleep: i.day.sleep, spend, money: (n) => bookMoney(n, i.currency), focus, off: i.day.off, today: i.today });
}
