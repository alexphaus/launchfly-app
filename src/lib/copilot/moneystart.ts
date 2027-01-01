// src/lib/copilot/moneystart.ts
// A new account from the three money answers (money/start.ts checks them): the
// profile, the balance, the next bill, who owes them. Writes only — no search,
// no brief, no model. The old first run did all three while somebody watched a
// button for a minute; this one is four inserts, and the first card is ready
// when the page is.
//
// The account is the one thing that must succeed. Anything after it that does
// not save is handed back in words, for the screen to say before it opens the
// app (invariant 13): a bill that silently went missing is a first card that
// says "covered" when it is not.
import { addEntry, saveOwed, setBookBalance } from './money/bookstore';
import type { MoneyStart } from './money/start';
import { copilotDb } from './db';
import { ensureSources, logEvent } from './store';
import { OPPORTUNITY_TYPES } from './types';

export async function startWithMoney(input: MoneyStart): Promise<{ pid: string; missed: string[] }> {
  // Foundation columns only, as completeOnboarding does and for its reason: a
  // later migration not yet run must never cost somebody the account.
  const { data, error } = await copilotDb()
    .from('copilot_profiles')
    .insert({
      name: input.name, email: input.email ?? null, headline: null, location: null, timezone: input.timezone,
      capacity: 'moderate', hunt_types: [...OPPORTUNITY_TYPES], onboarding_complete: true, last_seen_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error) throw error;
  const pid = data.id as string;

  const missed: string[] = [];
  const step = async (what: string, run: () => Promise<unknown>): Promise<boolean> => {
    try { await run(); return true; } catch (e) {
      console.error(`[copilot] money start: ${what}`, e);
      missed.push(`${what}: ${e instanceof Error ? e.message : 'the database did not take it'}`);
      return false;
    }
  };
  // The balance first: the book is kept in its currency, and a bill has no book to go in without it.
  const open = await step('Your balance was not saved', () => setBookBalance(pid, { balance: input.balance, currency: input.currency }));
  const { bill, owed } = input;
  if (bill && open) await step(`The bill (${bill.note}) was not saved`, () => addEntry(pid, { ...bill, currency: input.currency }));
  else if (bill) missed.push(`The bill (${bill.note}) was not saved either. Add it again once your balance is in`);
  if (owed) await step(`What ${owed.name} owes you was not saved`, () => saveOwed(pid, { direction: 'in', name: owed.name, amount: owed.amount, currency: input.currency, due_on: owed.due_on }));

  // For the older screens, which search from these when they are opened. They are made there too, so a failure costs nothing now.
  await ensureSources(pid).catch((e: unknown) => console.error('[copilot] money start: sources', e));
  await logEvent(pid, 'onboarding_complete', { start: 'money', bill: !!bill, owed: !!owed });
  return { pid, missed };
}
