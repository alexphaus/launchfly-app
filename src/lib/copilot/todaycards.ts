// src/lib/copilot/todaycards.ts
// What Today shows: at most three cards, one at a time, and then nothing.
//
// Decide dealt every decision the app could find, and its owner stopped opening
// it. A list that never ends is a second job. This one ends: the money first,
// because being short on rent is the thing that ruins the week; then whatever
// else really needs an answer; and after the last card the screen says to close
// the app. After a bad night it is one card, whatever else is waiting.
//
// Nothing here is filler. A card exists because a row does, and on most days
// there are fewer than three.
//
// Pure: no DB. copilot-core.test.ts holds it.

import { checkDay, isOver, runningTest, type BillAsk, type DayHome, type DayTest } from './day';
import { shiftDay } from './focus';
import { bookMoney } from './money/book';
import { dayWord, type Cover, type Debtor } from './money/cover';
import { dayLabel } from './money/ledger';
import type { OwedLine } from './money/owed';
import { waitingAsk } from './money/whatif';
import type { Noticed } from './noticed';

export const TODAY_MAX = 3;
/** After asking somebody, how long the card asks whether it came rather than asking them again. */
export const ASKED_FRESH_DAYS = 7;

export type TodayCard =
  /** Somebody was asked to wait for a bill: what did they say? */
  | { kind: 'reply'; key: string; ask: BillAsk }
  /** `who` is the one to ask now; `asked` when they already were, and on which day. */
  | { kind: 'money'; key: string; cover: Cover; asked: { debtor: Debtor; on: string } | null }
  | { kind: 'late'; key: string; line: OwedLine; asked: string | null }
  | { kind: 'check'; key: string; test: DayTest; on: string }
  | { kind: 'over'; key: string; test: DayTest }
  | { kind: 'noticed'; key: string; noticed: Noticed };

export interface TodayInput {
  today: string;
  /** Null while the book has not been read: the money card waits for it, and is never guessed. */
  cover: Cover | null;
  /** Everybody who owes the person, as the Money tab lists them. */
  owed: readonly OwedLine[];
  day: DayHome;
  noticed: Noticed | null;
  /** Cards answered today, by key. */
  gone: readonly string[];
}

/** The same gap is the same card: logging a coffee moves the figure on it and does not deal it again, and a new gap does. */
export function moneyKey(c: Cover): string {
  return c.state === 'short' ? `money:short:${c.on}` : c.state === 'covered' ? `money:ok:${c.on}` : `money:${c.state}`;
}

/** Everything today has, in order, before what was answered is taken off. */
export function todayAll(i: TodayInput): TodayCard[] {
  const out: TodayCard[] = [];
  const freshAsk = (id: string) => {
    const a = i.day.asked.find((x) => x.debt === id);
    return a && a.on >= shiftDay(i.today, -ASKED_FRESH_DAYS) ? a.on : null;
  };
  // Before the gap itself: a yes moves the bill, and the gap under it would be yesterday's.
  const ask = waitingAsk(i.day.billAsks, i.today);
  if (ask) out.push({ kind: 'reply', key: `reply:${ask.id}`, ask });
  if (i.cover) {
    const asked = i.cover.state === 'short'
      ? i.cover.who.map((d) => ({ debtor: d, on: freshAsk(d.id) })).find((x): x is { debtor: Debtor; on: string } => !!x.on) ?? null
      : null;
    out.push({ kind: 'money', key: moneyKey(i.cover), cover: i.cover, asked });
  }

  const test = runningTest(i.day);
  if (test) {
    const on = checkDay(test, i.today);
    // Its last day is asked about with the verdict, on one card: two about one test is one too many.
    if (isOver(test, i.today)) out.push({ kind: 'over', key: `over:${test.id}`, test });
    else if (on) out.push({ kind: 'check', key: `check:${test.id}:${on}`, test, on });
  }

  // Somebody past their date, when the card above is not already about them. One: the latest, and it is not a collections desk.
  const named = new Set(i.cover?.state === 'short' ? i.cover.who.map((d) => d.id) : []);
  const late = i.owed.filter((l) => l.direction === 'in' && l.late > 0 && !named.has(l.id)).sort((a, b) => b.late - a.late)[0];
  if (late) out.push({ kind: 'late', key: `late:${late.id}`, line: late, asked: freshAsk(late.id) });

  if (i.noticed) out.push({ kind: 'noticed', key: `noticed:${i.noticed.key}`, noticed: i.noticed });
  return out.slice(0, TODAY_MAX);
}

export interface TodayView {
  /** One card after a bad night, and the rest said to be waiting. */
  rest: boolean;
  /** What is left to answer, the one on screen first. */
  cards: TodayCard[];
  /** How many more wait behind the one on a bad night. */
  waiting: number;
  /** Something was dealt and answered: "see today's cards again" has something to show. */
  had: boolean;
}

export function todayView(i: TodayInput): TodayView {
  const all = todayAll(i);
  const left = all.filter((c) => !i.gone.includes(c.key));
  if (i.day.sleep[i.today] !== 'bad') return { rest: false, cards: left, waiting: 0, had: all.length > 0 };
  // After a bad night only money that is short is worth a decision, and its card is the whole screen.
  const first = all.find((c) => c.kind === 'money') ?? null;
  const gone = i.gone.includes(REST_KEY);
  return { rest: true, cards: gone || !first ? [] : [first], waiting: all.filter((c) => c !== first).length, had: !!first };
}
/** The bad-night card's own key: putting it away is not putting away tomorrow's look at the same bill. */
export const REST_KEY = 'rest';

/** "3 cards", "Last card", "1 card", "All done": what is left, at the top right. */
export function countLabel(v: TodayView): string {
  const n = v.cards.length;
  if (!n) return 'All done';
  if (n > 1) return `${n} cards`;
  return v.rest || !v.had ? '1 card' : 'Last card';
}

/* ─── Somebody late ───────────────────────────────────────────────────────── */

export const lateTitle = (l: OwedLine) => `${l.name} is ${l.late} ${l.late === 1 ? 'day' : 'days'} late with ${bookMoney(l.left, l.currency)}.`;
/** Friendly, with the date and the amount and no reason given: none is needed for money that is due. */
export function lateMessage(l: OwedLine, today: string): string {
  const first = l.name.trim().split(/\s+/)[0] || l.name.trim();
  const due = l.due ? ` that was due ${/^\d/.test(dayWord(l.due, today)) ? `on ${dayLabel(l.due)}` : dayWord(l.due, today)}` : '';
  return `Hi ${first}, a quick reminder about the ${bookMoney(l.left, l.currency)}${due}. Could you send it today?`;
}

/** "You asked Marco yesterday." */
export function askedLine(name: string, on: string, today: string): string {
  const w = dayWord(on, today);
  return `You asked ${name.trim().split(/\s+/)[0]} ${/^\d/.test(w) ? `on ${w}` : w}.`;
}
