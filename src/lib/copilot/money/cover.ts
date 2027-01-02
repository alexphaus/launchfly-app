// src/lib/copilot/money/cover.ts
// Will the balance cover the next bill, and if not, who could close the gap.
//
// The book already knew the balance, every bill ahead and who owes money, each
// on a screen of its own, and nobody puts three screens together on the day it
// matters. This is the one sum: the balance walked through the bills (bills.ts)
// to the first day it does not reach, how much is missing that day, and the
// person's own debtors, the one worth asking first.
//
// It is worked out with the book (bookstore.ts) rather than beside it, so Today
// and the Money tab cannot name two different gaps, and logging a move or a
// payment moves both at once.
//
// Money that has not arrived counts for nothing, as in safeToSpend: what Marco
// owes is a way to close the gap, never a reason to say there is none.
//
// Pure: no DB, no network. copilot-core.test.ts holds it.

import type { Obligation } from '../obligations';
import type { BillDue, BillSource } from './bills';
import { bookMoney } from './book';
import { latestRate, toCode, type FxTable } from './fx';
import { addDay, dayLabel, daysBetween } from './ledger';
import type { Lasts } from './lasts';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Names put on a gap nobody covers alone. A fourth message is not a plan, it is a list. */
const ASK_MAX = 3;

/** How long a bill is asked to wait: a week is a favour, a month is a new arrangement. */
export const MOVE_DAYS = 7;
/** How far past the day in question the bills are read, so that one moved off it is still seen where it lands. */
export const MOVE_ROOM = MOVE_DAYS + 3;

/** Somebody who owes the person, as the card asks them. */
export interface Debtor {
  id: string;
  name: string;
  /** What is left of it, in the book's currency. */
  amount: number;
  /** The same in the debt's own currency, when that is another one: what the message asks for. */
  own: { amount: number; currency: string } | null;
  due: string | null;
}

export interface CoverBill {
  name: string;
  amount: number;
  /** Money the person owes somebody by name, not a bill that comes round. */
  owed: boolean;
  /** The day it was due, when that has gone: bills.ts counts it from tomorrow. */
  overdue: string | null;
}

/** A bill still to come, with what it takes to ask about it or take it out (whatif.ts). */
export interface AheadBill extends CoverBill {
  on: string;
  /** In the debt's own currency, when that is another one: what the message names. */
  own: { amount: number; currency: string } | null;
  /** Null when there is nothing here to change: a later turn of it, or a row off a statement. */
  src: BillSource | null;
}

export interface Cover {
  /** `start`: no balance to work from. `nobill`: nothing known to be due. */
  state: 'start' | 'nobill' | 'short' | 'covered';
  currency: string;
  today: string;
  balance: number;
  /** The day in question: the first the balance does not reach, else the next with a bill on it. Null without one. */
  on: string | null;
  /** Every bill on that day, biggest first. */
  bills: CoverBill[];
  /** Bills before that day, already taken off the balance here. */
  before: { count: number; amount: number };
  /** What is missing on that day; 0 when it is covered. */
  short: number;
  /** What is left after that day; 0 when it is not covered. */
  left: number;
  /** Bills after that day, inside the days looked at, and whether the balance reaches them too. Always reached: the first that is not is the day above. */
  later: { count: number; last: string | null };
  /** Who to ask, best first; empty when nothing is short or nobody owes anything. */
  who: Debtor[];
  /** What is still missing once all of `who` have paid. */
  stillShort: number;
  /** Today's spending, already out of the balance: for what a usual day still has to take. */
  spentToday: number;
  /** Every bill ahead, soonest first, when something is short: what Today's choices are tried against. Optional: a copy kept on a phone can be older. */
  ahead?: AheadBill[];
}

export interface CoverInput {
  currency: string;
  today: string;
  /** Null before the book has a balance to start from. */
  balance: number | null;
  /** Due after today, soonest first, in `currency` (bills.ts billsDue). */
  due: readonly BillDue[];
  /** Open debts, either way, at what is left of them. */
  owed: ReadonlyArray<Pick<Obligation, 'id' | 'direction' | 'counterparty' | 'amount' | 'currency' | 'due_on'>>;
  /** What a debt that names no currency is in. */
  main: string;
  fx: FxTable;
  spentToday?: number;
  /** The bills ahead and MOVE_ROOM days more; `due` when absent. */
  further?: readonly BillDue[];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function coverNext(i: CoverInput): Cover {
  const base: Cover = {
    state: 'start', currency: i.currency, today: i.today, balance: 0, on: null, bills: [], before: { count: 0, amount: 0 },
    short: 0, left: 0, later: { count: 0, last: null }, who: [], stillShort: 0, spentToday: round2(i.spentToday ?? 0),
  };
  if (i.balance == null || !Number.isFinite(i.balance)) return base;
  const balance = round2(i.balance);
  const due = i.due.filter((b) => b.on > i.today && b.amount > 0);
  if (!due.length) return { ...base, state: 'nobill', balance };

  // A day at a time, not a bill at a time: rent and internet on one day are one
  // question, and which of the two "broke" it depends only on the order read.
  const days = [...new Set(due.map((b) => b.on))].sort();
  const through = (on: string) => round2(due.filter((b) => b.on <= on).reduce((a, b) => a + b.amount, 0));
  const broke = days.find((on) => through(on) > balance + 0.005) ?? null;
  const on = broke ?? days[0];

  const debts = i.owed.filter((o) => o.direction === 'out');
  const debtOf = (b: BillDue) => debts.find((o) => (b.src?.kind === 'debt' ? o.id === b.src.id : sameName(o.counterparty, b.name)));
  const billOf = (b: BillDue): CoverBill => {
    const debt = debtOf(b);
    return { name: b.name, amount: round2(b.amount), owed: !!debt, overdue: debt?.due_on && debt.due_on <= i.today ? debt.due_on : null };
  };
  const bills = due.filter((b) => b.on === on).sort((a, b) => b.amount - a.amount).map(billOf);
  const earlier = due.filter((b) => b.on < on);
  const later = due.filter((b) => b.on > on);
  const short = broke ? round2(through(on) - balance) : 0;
  const who = short > 0 ? whoCovers(debtorsOf(i), short, i.today) : [];
  return {
    ...base,
    state: broke ? 'short' : 'covered',
    balance, on, bills,
    before: { count: earlier.length, amount: round2(earlier.reduce((a, b) => a + b.amount, 0)) },
    short,
    left: broke ? 0 : round2(balance - through(on)),
    later: { count: later.length, last: later[later.length - 1]?.on ?? null },
    who,
    stillShort: short > 0 ? Math.max(0, round2(short - who.reduce((a, d) => a + d.amount, 0))) : 0,
    // Only a gap has choices to try, and a covered month is thirty rows the phone would carry for nothing.
    ...(broke ? {
      ahead: (i.further ?? i.due).filter((b) => b.on > i.today && b.amount > 0).map((b): AheadBill => {
        const debt = debtOf(b);
        const code = debt ? toCode(debt.currency) ?? i.main : i.currency;
        return { ...billOf(b), on: b.on, own: debt && code !== i.currency ? { amount: round2(debt.amount), currency: code } : null, src: b.src ?? null };
      }),
    } : {}),
  };
}

/** Everybody who owes the person, in the book's currency. One with no rate into it is left out: a guess would be a promise. */
function debtorsOf(i: CoverInput): Debtor[] {
  return i.owed.flatMap((o): Debtor[] => {
    if (o.direction !== 'in' || !(o.amount > 0)) return [];
    const code = toCode(o.currency) ?? i.main;
    if (code === i.currency) return [{ id: o.id, name: o.counterparty, amount: round2(o.amount), own: null, due: o.due_on }];
    const rate = latestRate(i.fx, code, i.currency);
    return rate ? [{ id: o.id, name: o.counterparty, amount: round2(o.amount * rate.rate), own: { amount: round2(o.amount), currency: code }, due: o.due_on }] : [];
  });
}

/**
 * Who to ask. One person who covers it alone beats two who do together: it is
 * one message. Among those, whoever is most clearly due — late, then soonest,
 * then no date, then not due yet — and then the smallest, which asks for the
 * least more than is needed.
 */
export function whoCovers(all: readonly Debtor[], short: number, today: string): Debtor[] {
  const rank = (d: Debtor) => (d.due == null ? 1 : d.due <= today ? 0 : 2);
  const order = [...all].sort((a, b) => rank(a) - rank(b) || (a.due ?? '').localeCompare(b.due ?? '') || a.amount - b.amount);
  const alone = order.filter((d) => d.amount >= short);
  if (alone.length) return [alone[0]];
  // Nobody covers it alone: the biggest first within each rank, so it takes the fewest messages.
  const many = [...all].sort((a, b) => rank(a) - rank(b) || b.amount - a.amount);
  const out: Debtor[] = [];
  let sum = 0;
  for (const d of many) {
    if (sum >= short || out.length >= ASK_MAX) break;
    out.push(d);
    sum += d.amount;
  }
  return out;
}

/* ─── What a usual day still takes ────────────────────────────────────────── */

/**
 * The balance covers the bill today, and at the usual spending it will not by
 * then. Null when it will, or when nothing says what a usual day takes: only a
 * habit read off the rows counts (lasts.ts), since a monthly average already
 * has the rent in it and would take it off twice.
 */
export function tightBy(c: Cover, lasts: Pick<Lasts, 'basis' | 'perDay' | 'currency'> | null | undefined): { short: number; perDay: number; days: number } | null {
  if (c.state !== 'covered' || !c.on) return null;
  const usual = usualUntil(c, lasts);
  if (!usual || usual.takes <= c.left) return null;
  return { short: round2(usual.takes - c.left), perDay: usual.perDay, days: usual.days };
}

/** What the days before the bill usually take, today counted for what is left of it. Null without a habit in the book's currency. */
export function usualUntil(c: Cover, lasts: Pick<Lasts, 'basis' | 'perDay' | 'currency'> | null | undefined): { takes: number; perDay: number; days: number } | null {
  if (!c.on || !lasts || lasts.basis !== 'habits' || lasts.currency !== c.currency || !(lasts.perDay > 0)) return null;
  const days = daysBetween(c.today, c.on);
  if (days < 1) return null;
  return { takes: round2(Math.max(0, lasts.perDay - c.spentToday) + lasts.perDay * (days - 1)), perDay: lasts.perDay, days };
}

/* ─── Saying it ───────────────────────────────────────────────────────────── */

/**
 * Whole units from a hundred up: "₱1,991 short", with the cents left to the
 * book. Rounded up for what is missing and down for what is there, so the card
 * never says a peso less than is needed.
 */
export function coverMoney(n: number, currency: string, way: 'up' | 'down' = 'down'): string {
  const a = Math.abs(n);
  if (a < 100) return bookMoney(n, currency);
  return bookMoney(way === 'up' ? Math.ceil(n - 1e-9) : Math.floor(n + 1e-9), currency);
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "tomorrow", "Sunday", "15 Jan": a weekday only while it can mean one day. */
export function dayWord(on: string, today: string): string {
  const n = daysBetween(today, on);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return WEEKDAY[new Date(`${on}T00:00:00Z`).getUTCDay()];
  return dayLabel(on);
}
/** The same after a bill: "on Sunday", "tomorrow". */
export function onDay(on: string, today: string): string {
  const w = dayWord(on, today);
  return /^(today|tomorrow|yesterday)$/.test(w) ? w : `on ${w}`;
}

/** Bills said as a word rather than a name: "rent", not "Rent". Anything else is a name and keeps its own letters. */
const COMMON = /^(rent|housing|internet|wifi|electricity|electric|power|water|gas|phone|mobile|load|loan|tuition|insurance|utilities|groceries|mortgage|tax|taxes|dues|subscription|subscriptions|car|transportation|credit card|sss|pag-ibig|philhealth)$/i;
const ACRONYM = /^(sss|pag-ibig|philhealth)$/i;
export const isCommonBill = (name: string) => COMMON.test(name.trim());
export function billWord(name: string): string {
  const n = name.trim();
  return isCommonBill(n) && !ACRONYM.test(n) ? n.toLowerCase() : n;
}

/** What is due that day: "rent", "rent and internet", "3 bills", "what you owe Juan". */
export function billsWords(c: Cover): string {
  const say = (b: CoverBill) => (b.owed ? `what you owe ${b.name.trim()}` : billWord(b.name));
  if (c.bills.length === 1) return say(c.bills[0]);
  if (c.bills.length === 2) return `${say(c.bills[0])} and ${say(c.bills[1])}`;
  return `${c.bills.length} bills`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Rent is", "Utilities are": a common word's own number; a name is one thing however it ends. */
const isAre = (names: string[]) => (names.length > 1 || (isCommonBill(names[0] ?? '') && /[^s]s$/i.test(names[0]) && !ACRONYM.test(names[0])) ? 'are' : 'is');

/** The card's headline, and the line the Money tab puts under the balance when something is short. */
export function coverTitle(c: Cover): string {
  if (c.state === 'start') return 'What do you have right now?';
  if (c.state === 'nobill') return c.balance < 0 ? `You’re ${coverMoney(-c.balance, c.currency, 'up')} below zero.` : 'Nothing due that you’ve told me about.';
  if (c.state === 'short') return `You’re ${shortLine(c)}.`;
  return `${cap(billsWords(c))} ${onDay(c.on!, c.today)} ${isAre(c.bills.map((b) => b.name))} covered.`;
}
/** "₱800 short for rent on Sunday". */
export function shortLine(c: Cover): string {
  return `${coverMoney(c.short, c.currency, 'up')} short for ${billsWords(c)} ${onDay(c.on!, c.today)}`;
}

/** Under the bar: the bills that come first and are already counted. Said, or the sum on the card does not add up. */
export function beforeLine(c: Cover): string | null {
  if (c.state !== 'short' || !c.before.count) return null;
  return `After ${coverMoney(c.before.amount, c.currency, 'up')} for ${c.before.count === 1 ? 'the bill' : `${c.before.count} bills`} due before it.`;
}

/** "Marco owes you ₱1,200. That covers it." Null when nobody owes the person anything that can be counted. */
export function whoLine(c: Cover): string | null {
  if (c.state !== 'short' || !c.who.length) return null;
  const owes = (d: Debtor) => `${d.name} owes you ${d.own ? `${bookMoney(d.own.amount, d.own.currency)} (about ${coverMoney(d.amount, c.currency)})` : bookMoney(d.amount, c.currency)}`;
  const list = c.who.map(owes);
  const said = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  if (c.stillShort > 0) return `${said}. That still leaves ${coverMoney(c.stillShort, c.currency, 'up')} to find.`;
  return `${said}. ${c.who.length === 1 ? 'That covers it.' : 'Together that covers it.'}`;
}

/**
 * The message, in the person's voice, for them to send from their own app
 * (invariant 4). It gives the reason as they would: the rent by its name, and
 * nothing that is somebody else's business — another person they owe is "a
 * bill". A debt not due yet is asked for early, never as if it were late.
 */
export function askMessage(c: Cover, d: Debtor): string {
  const first = d.name.trim().split(/\s+/)[0] || d.name.trim();
  const amount = d.own ? bookMoney(d.own.amount, d.own.currency) : bookMoney(d.amount, c.currency);
  const common = c.bills.filter((b) => !b.owed && isCommonBill(b.name));
  const reason = common.length === 1 && c.bills.length === 1
    ? `my ${billWord(common[0].name)} ${isAre([common[0].name])} due ${c.on ? dayWordOn(c.on, c.today) : 'soon'}`
    : `I have ${c.bills.length > 1 ? 'bills' : 'a bill'} due ${c.on ? dayWordOn(c.on, c.today) : 'soon'}`;
  const ask = d.due && d.due > c.today
    ? `I know the ${amount} isn’t due until ${dayWord(d.due, c.today)}. Could you send it early?`
    : `Could you send the ${amount} today?`;
  return `Hi ${first}, ${reason}. ${ask}`;
}
/** "is due Sunday", but "is due on 15 Jan". */
const dayWordOn = (on: string, today: string) => (/^\d/.test(dayWord(on, today)) ? `on ${dayWord(on, today)}` : dayWord(on, today));

/** How much of the bar is filled: the balance that reaches this day's bills, against what they come to. */
export function coverShare(c: Cover): { have: number; need: number; share: number } {
  const need = round2(c.bills.reduce((a, b) => a + b.amount, 0));
  const have = Math.max(0, round2(c.balance - c.before.amount));
  return { have, need, share: need > 0 ? Math.max(0, Math.min(1, have / need)) : 0 };
}

/** A covered bill, in one more line: what is left after it, and whether the next ones are reached too. */
export function afterLine(c: Cover): string | null {
  if (c.state !== 'covered') return null;
  const left = `You’ll have ${coverMoney(c.left, c.currency)} left after it.`;
  if (!c.later.count || !c.later.last) return left;
  return c.later.count === 1
    ? `${left} The next bill, ${onDay(c.later.last, c.today)}, is covered too.`
    : `${left} The ${c.later.count} bills after it, up to ${dayLabel(c.later.last)}, are covered too.`;
}

/** The last day looked at: a screen saying "nothing due" says over how long. */
export const coverUntil = (today: string, days: number) => dayLabel(addDay(today, days - 1));
