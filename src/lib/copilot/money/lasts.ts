// src/lib/copilot/money/lasts.ts
// How long the money lasts, in days: what is there now, walked forward a day at
// a time through what the person usually spends and the bills already known.
//
// Runway was cash over an average month: a slow estimate of a slow thing. With
// two days of cash it read "0.1 months", and the sum behind it was wrong at that
// length — a rent already paid was spread over every day, the one due on Friday
// was not on Friday, and a fortnight of spending less waited for the month to
// end before it counted. runway_months stays what it was for everything that
// decides by it (metrics.ts); this is the figure a person is told.
//
// The walk, and why each part:
//   everyday  the last WINDOW_DAYS of rows, a recent day counting more than an
//             old one, and each weekday by its own habit once there are weeks of
//             it to go on
//   bills     pending moves, repeats, rhythms found in the statements and money
//             owed by name, each on its own day — and out of the everyday rate,
//             so none is counted twice
//   one-offs  a purchase far over a usual day says little about the next week
//             and something about the next half year: counted after BIG_AFTER_DAYS
//
// Money that has not arrived counts for nothing, as in safeToSpend: a figure
// people plan on errs low. Every number is off rows the person has (invariant 2).
//
// Pure: no DB, no network. copilot-core.test.ts holds it.

import type { Finance } from '../types';
import { amountIn, billsAhead, billsDue, sameBill, type Bill, type BillDue, type BillsInput } from './bills';
import { toCode } from './fx';
import { addDay, dayLabel, daysBetween, moneyText } from './ledger';

/** How far back habits are read. */
export const WINDOW_DAYS = 90;
/** A day this long ago counts half as much as yesterday. */
export const HALF_LIFE_DAYS = 30;
/** Under this much history, or this few days with spending in it, there is no habit to read. */
export const MIN_HISTORY_DAYS = 14;
export const MIN_SPENDING_DAYS = 5;
/** Weeks of rows before a Saturday may differ from a Tuesday. */
const WEEKDAY_MIN_DAYS = 28;
/** A single purchase this many usual days big is a one-off, not a habit. */
const BIG_TIMES = 5;
/** One-offs are spread over the days past this one. */
export const BIG_AFTER_DAYS = 30;
/** Past this the walk stops: two years out it is a story, not a sum. */
export const LASTS_MAX_DAYS = 730;
export type LastsBill = BillDue;

export interface Lasts {
  /** Whole days the money covers, today the first. Zero: it does not cover today. */
  days: number;
  /** True when it outlasts the walk. */
  capped: boolean;
  /** What the days were worked out from: daily habits, or one monthly figure when there is no habit to read or the person typed theirs. */
  basis: 'habits' | 'month' | 'typed';
  cash: number;
  /** The main currency, as a code. */
  currency: string;
  /** What a usual day takes, bills aside (all in, on a monthly basis). */
  perDay: number;
  /** Days of rows the habit was read from. */
  over: number;
  /** Bills due inside the days it lasts and the one that ends it, soonest first. */
  bills: LastsBill[];
  /** One-off purchases in the window, left out of the first BIG_AFTER_DAYS. */
  oneOffs: number;
  /** Owed with no date to count it on: in no day above, so it is said. */
  undated: number;
  /** Spending rows in the window with no currency, or no rate into the main one: not in the figure, so it is said. */
  unread: number;
}

interface Row { on: string; out: number; key: string; owed: boolean }
const weekday = (on: string) => new Date(`${on}T00:00:00Z`).getUTCDay();

/** What the bills are read from (bills.ts), in the main currency, and the finance row. */
export interface LastsInput extends Omit<BillsInput, 'currency'> {
  finance: Finance | null | undefined;
  main: string;
}

/** Null without cash, or without anything that says what goes out. */
export function moneyLasts(input: LastsInput): Lasts | null {
  const f = input.finance ?? {};
  if (f.cash == null || !Number.isFinite(f.cash)) return null;
  const currency = toCode(input.main) ?? input.main;
  const base = { cash: f.cash, currency };

  // A monthly spend the person typed is theirs: their rows do not argue with it.
  const typed = !!f.monthly_burn && (f.source?.monthly_burn !== 'statement' || !!f.typed_in?.monthly_burn);
  const { bills, debts, undated } = billsAhead({ ...input, currency });
  const habit = typed ? null : habitOf(input, currency, bills.filter((b) => b.rule));
  if (!habit) {
    if (!f.monthly_burn || f.monthly_burn <= 0) return null;
    // The month's figure has the bills in it, and not a debt owed by name.
    const perDay = f.monthly_burn / 30.44;
    const w = walk(f.cash, input.today, debts, () => perDay);
    return { ...base, ...w, basis: typed ? 'typed' : 'month', perDay, over: 0, oneOffs: 0, undated, unread: 0 };
  }

  const { rate, perDay, over, big, spentToday, unread } = habit;
  const w = walk(f.cash, input.today, bills, (on, i) =>
    // Today's spending is already out of the cash: only what a usual day still has to come.
    (i === 0 ? Math.max(0, rate(on) - spentToday) : rate(on)) + (i >= BIG_AFTER_DAYS ? big / over : 0));
  return { ...base, ...w, basis: 'habits', perDay, over, oneOffs: big, undated, unread };
}

/** The cash, a day at a time, until a day it does not cover. */
function walk(cash: number, today: string, bills: Bill[], takes: (on: string, i: number) => number): { days: number; capped: boolean; bills: LastsBill[] } {
  const due = new Map<string, LastsBill[]>();
  for (const b of billsDue(bills, today, addDay(today, LASTS_MAX_DAYS))) due.set(b.on, [...(due.get(b.on) ?? []), b]);
  let left = cash;
  let days = 0;
  const met: LastsBill[] = [];
  for (; days < LASTS_MAX_DAYS; days++) {
    const on = addDay(today, days);
    const bill = due.get(on) ?? [];
    // The name, the sum and the day: what a bill is behind them is for the card that can change it.
    met.push(...bill.map((b) => ({ on: b.on, amount: b.amount, name: b.name })));
    left -= takes(on, days) + bill.reduce((a, b) => a + b.amount, 0);
    // Half a cent: a day short by the rounding of eighteen subtractions is not short.
    if (left < -0.005) break;
  }
  return { days, capped: days >= LASTS_MAX_DAYS, bills: met.slice(0, 50) };
}

/** What a usual day takes, once the bills that come round are out of it. */
function habitOf(input: LastsInput, currency: string, rhythms: Array<{ key: string; amount: number }>) {
  const { today } = input;
  const into = amountIn(input.fx, currency, today);
  const past: Array<Row & { account: string }> = [];
  let unread = 0;
  for (const t of input.txs) {
    if (t.amount >= 0 || t.on > today || input.own.has(t.key)) continue;
    const amount = into(-t.amount, t.currency, t.on);
    if (amount == null) { if (daysBetween(t.on, today) <= WINDOW_DAYS) unread++; continue; }
    past.push({ on: t.on, out: amount, key: t.key, account: t.accountId ?? '', owed: !!t.owed });
  }
  if (!past.length) return null;

  // Rows that stopped days ago are read to where they stop: the days since are
  // not days nothing was spent. A month of silence is no habit at all.
  const newest = past.reduce((a, r) => (r.on > a ? r.on : a), past[0].on);
  if (daysBetween(newest, today) > 31) return null;
  const yesterday = addDay(today, -1);
  const end = daysBetween(newest, yesterday) > 3 ? newest : yesterday;
  // An account whose rows ended a month before the newest does not open the window for the ones still written.
  const ends = new Map<string, string>();
  for (const r of past) if (r.on > (ends.get(r.account) ?? '')) ends.set(r.account, r.on);
  const live = past.filter((r) => daysBetween(ends.get(r.account)!, newest) <= 31);
  const first = live.reduce((a, r) => (r.on < a ? r.on : a), end);
  const from = first > addDay(end, -(WINDOW_DAYS - 1)) ? first : addDay(end, -(WINDOW_DAYS - 1));
  const over = daysBetween(from, end) + 1;
  if (over < MIN_HISTORY_DAYS) return null;

  // What is left once the bills that come round are out is the everyday. A debt paid off is not a habit either.
  const everyday = live.filter((r) => r.on >= from && !r.owed && !rhythms.some((b) => sameBill(b, { key: r.key, amount: r.out })));
  const spentToday = everyday.filter((r) => r.on === today).reduce((a, r) => a + r.out, 0);
  const window = everyday.filter((r) => r.on <= end);
  const totals = (rows: Row[]) => {
    const by = new Map<string, number>();
    for (const r of rows) by.set(r.on, (by.get(r.on) ?? 0) + r.out);
    return by;
  };
  const spentOn = [...totals(window).values()].sort((a, b) => a - b);
  if (spentOn.length < MIN_SPENDING_DAYS) return null;
  const usual = spentOn[Math.floor((spentOn.length - 1) / 2)];
  // Twice a month or more is how this person spends, whatever the size.
  const large = window.filter((r) => r.out > usual * BIG_TIMES);
  const oneOff = large.length <= Math.max(1, over / 30) ? new Set(large) : new Set<Row>();
  const by = totals(window.filter((r) => !oneOff.has(r)));

  let sum = 0;
  let weight = 0;
  const daySum = Array<number>(7).fill(0);
  const dayWeight = Array<number>(7).fill(0);
  for (let i = 0; i < over; i++) {
    const on = addDay(end, -i);
    const w = 0.5 ** (i / HALF_LIFE_DAYS);
    const out = by.get(on) ?? 0;
    sum += w * out; weight += w;
    daySum[weekday(on)] += w * out; dayWeight[weekday(on)] += w;
  }
  const perDay = sum / weight;
  // Each weekday leans from the average to its own as its weeks add up, so one
  // big Saturday does not make every Saturday big. Scaled so a week still adds
  // up to seven usual days.
  const weeks = over / 7;
  const lean = perDay > 0 && over >= WEEKDAY_MIN_DAYS
    ? daySum.map((s, i) => ((s / dayWeight[i] / perDay) * weeks + 4) / (weeks + 4))
    : Array<number>(7).fill(1);
  const mean = lean.reduce((a, b) => a + b, 0) / 7;
  const big = [...oneOff].reduce((a, r) => a + r.out, 0);
  return { rate: (on: string) => (perDay * lean[weekday(on)]) / mean, perDay, over, big, spentToday, unread };
}

/* ─── Said ────────────────────────────────────────────────────────────────── */

/** "5 days", "1 week", "3 weeks", "6 months": the largest unit that still says something, rounded down. */
export function spanWords(days: number): string {
  const n = (k: number, unit: string) => `${k} ${unit}${k === 1 ? '' : 's'}`;
  if (days < 14) return days === 7 ? '1 week' : n(days, 'day');
  if (days < 61) return n(Math.floor(days / 7), 'week');
  return n(Math.floor(days / 30.44), 'month');
}

/** The figure alone, for a tile: "5 days", "Over 2 years", "Under a day". */
export function lastsShort(l: Pick<Lasts, 'days' | 'capped'>): string {
  return l.capped ? 'Over 2 years' : l.days < 1 ? 'Under a day' : spanWords(l.days);
}

/** The Money tab's line: "Lasts about 5 days". */
export function lastsLine(l: Pick<Lasts, 'days' | 'capped' | 'cash'>): string {
  if (l.cash <= 0) return 'No money left in your balance';
  if (l.capped) return 'Lasts over 2 years';
  return l.days < 1 ? 'May not last today' : `Lasts about ${spanWords(l.days)}`;
}

/** Where the figure comes from, one sentence each. */
export function lastsWhy(l: Lasts): string[] {
  const m = (n: number) => moneyText(n, l.currency);
  const shown = l.bills.slice(0, 3);
  const more = l.bills.length - shown.length;
  const bills = shown.length ? `Bills on the way: ${shown.map((b) => `${b.name} ${m(b.amount)} on ${dayLabel(b.on)}`).join(', ')}${more > 0 ? `, and ${more}${l.bills.length >= 50 ? ' or more' : ''} after` : ''}.` : '';
  const undated = l.undated > 0 ? `${m(l.undated)} you owe has no date, so it is not counted.` : '';
  if (l.basis !== 'habits') {
    return [`${m(l.cash)} now, at ${m(l.perDay)} a day: ${l.basis === 'typed' ? 'the monthly spend you typed' : 'your average month'}, spread evenly.`, bills, undated].filter(Boolean);
  }
  return [
    `${m(l.cash)} now. A usual day takes about ${m(l.perDay)}, from your last ${l.over} days, recent ones counting more.`,
    bills,
    l.oneOffs > 0 ? `${m(l.oneOffs)} of one-off purchases in those days ${l.days > BIG_AFTER_DAYS ? 'counts only after the first month' : 'is not counted as a habit'}.` : '',
    undated,
    l.unread > 0 ? `${l.unread} row${l.unread === 1 ? '' : 's'} with no currency or no rate ${l.unread === 1 ? 'is' : 'are'} left out, so it may last less.` : '',
    'Money that has not arrived is not counted.',
  ].filter(Boolean);
}
