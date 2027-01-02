// src/lib/copilot/money/whatif.ts
// What each way out of a gap would do, worked out before it is done.
//
// Today said how much was missing and then, when nobody owed the person
// anything, had nothing more to say: the one card that mattered ended in
// "Add who owes you". Its owner already had two assistants telling them to ask
// the landlord and cancel a subscription. What neither could say is what that
// would come to, because neither has the balance, the bills and what a day
// costs in one place. So: the days ahead as a line, a few things that could be
// done, and the line drawn again with the ones that are ticked.
//
// Every choice here is made from a row: a debtor, a bill that can be asked
// about, a bill the book can take out, and what is still missing after them.
// Nothing is suggested that the app would have to make up, and nothing is
// offered that it cannot then do (invariants 2 and 7).
//
// The gap the card opens on is cover.ts's, bills alone, so Today and the Money
// tab name one figure. The line also takes off what a usual day costs, when
// there is a habit to read it from: a fortnight without food is not a plan.
//
// Pure: no DB, no network. copilot-core.test.ts holds it.

import type { BillAsk } from '../day';
import { bookMoney } from './book';
import {
  MOVE_DAYS, MOVE_ROOM, billWord, billsWords, coverMoney, coverTitle, dayWord, onDay, type AheadBill, type Cover, type Debtor,
} from './cover';
import { addDay, dayLabel, daysBetween } from './ledger';
import type { Lasts } from './lasts';

/** How far the line looks, at least. Two weeks is the next pay for most people, and as far as a guess about food holds. */
export const LOOK_DAYS = 14;
/** Rows on the card, the last of them what is still missing. Five would scroll on the phones this is for. */
const CHOICES_MAX = 4;
const DEBTORS_MAX = 2;
/** A bill is asked about once a turn, whatever the answer: a landlord who just said yes is not asked again the same week. Next month may be. */
const ANSWER_DAYS = 20;

const round2 = (n: number) => Math.round(n * 100) / 100;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const first = (name: string) => name.trim().split(/\s+/)[0] || name.trim();

/** The ones with a landlord behind them, said so: nobody writes to "Rent Room". */
const RENT = /\b(rent|rental|landlord|landlady|apartment|condo|boarding|bedspace|room|lease|upa)\b/i;
/**
 * Never offered as something to go without, whatever it would save. A wrong "no"
 * here costs a row; a wrong "yes" tells somebody to drop their medicine.
 */
const NEEDED = /\b(mortgage|housing|electric(ity)?|power|meralco|kuryente|water|maynilad|tubig|gas|internet|wi-?fi|pldt|converge|phone|mobile|load|loan|utang|tuition|school|insurance|tax(es)?|bir|sss|pag-?ibig|philhealth|credit card|utilit(y|ies)|dues|medicine|medical|meds|doctor|hospital|dentist|pharmacy|therapy|food|grocer(y|ies)|transport(ation)?|fare|childcare|salary|payroll)\b/i;
/** Charged to a card by a machine, and holding up something: nobody there to ask for a week, and cancelling it takes a client's site down. */
const CHARGED = /\b(vps|hosting|servers?|domains?|contabo|aws|vercel|supabase|hetzner|digital ?ocean|cloudflare)\b/i;
export const isRent = (name: string) => RENT.test(name);
const canGo = (b: AheadBill) => b.src?.kind === 'row' && !b.owed && !isRent(b.name) && !NEEDED.test(b.name) && !CHARGED.test(b.name);

export type Choice =
  | { kind: 'debtor'; key: string; debtor: Debtor }
  | { kind: 'move'; key: string; bill: AheadBill; to: string; last: boolean | null }
  | { kind: 'drop'; key: string; bill: AheadBill };
export const BRING = 'bring';

/** The bills ahead, or the day in question alone off a phone's older copy of the book: enough for the line, with nothing in it to change. */
function aheadOf(c: Cover): AheadBill[] {
  if (c.ahead) return c.ahead.filter((b) => b.on > c.today);
  if (!c.on) return [];
  const on = c.on;
  const rest = c.before.amount > 0 ? [{ name: 'Bills before it', amount: c.before.amount, owed: false, overdue: null, on, own: null, src: null }] : [];
  return [...c.bills.map((b) => ({ ...b, on, own: null, src: null })), ...rest];
}

/** The last day drawn: far enough that a bill put off by a week is still on it. */
export function lookTo(c: Cover): string {
  const two = addDay(c.today, LOOK_DAYS);
  const past = c.on ? addDay(c.on, MOVE_ROOM) : two;
  return past > two ? past : two;
}

/** What a usual day takes, in the book's currency. Null without a habit: a monthly average has the rent in it, and would take it off twice. */
export function usualDay(c: Cover, lasts: Pick<Lasts, 'basis' | 'perDay' | 'currency'> | null | undefined): number | null {
  return lasts && lasts.basis === 'habits' && lasts.currency === c.currency && lasts.perDay > 0 ? round2(lasts.perDay) : null;
}

const sameBillName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The things that could be done about this gap, best first; what is still missing is the walk's to say. */
export function choicesFor(c: Cover, asks: readonly BillAsk[] = []): Choice[] {
  if (c.state !== 'short' || !c.on) return [];
  const ahead = aheadOf(c);
  const out: Choice[] = c.who.slice(0, DEBTORS_MAX).map((d) => ({ kind: 'debtor', key: `debtor:${d.id}`, debtor: d }));

  // One bill to ask about: the biggest that is due by then. Not one asked about already this time round.
  const big = (a: AheadBill, b: AheadBill) => b.amount - a.amount;
  const asked = (b: AheadBill) => asks.some((a) => sameBillName(a.name, b.name) && a.on > addDay(c.today, -ANSWER_DAYS));
  // Every week it is due again before the week is out: there is nowhere to move it to.
  const move = ahead.filter((b) => b.on <= c.on! && b.src && b.src.every !== 'week' && !canGo(b) && !CHARGED.test(b.name) && !asked(b)).sort(big)[0];
  if (move) {
    const before = asks.find((a) => sameBillName(a.name, move.name) && a.yes != null);
    out.push({ kind: 'move', key: `move:${move.src!.kind}:${move.src!.id}`, bill: move, to: addDay(move.on, MOVE_DAYS), last: before?.yes ?? null });
  }

  // One to go without: by the day in question if there is one, else the biggest in the days drawn.
  const end = lookTo(c);
  const free = ahead.filter((b) => b.on <= end && canGo(b)).sort(big);
  const drop = free.find((b) => b.on <= c.on!) ?? free[0];
  if (drop) out.push({ kind: 'drop', key: `drop:${drop.src!.id}`, bill: drop });
  return out.slice(0, CHOICES_MAX - 1);
}

export interface WhatIf {
  /** What is left at the end of each day, today first. */
  days: Array<{ on: string; left: number }>;
  /** The first day it does not reach, how much is missing that day, and the bills on it. Null when it reaches the last day. */
  breaks: { on: string; short: number; bills: AheadBill[] } | null;
  /** What would still have to come in to reach the last day: all of it, and the part needed on the first day it runs out. Null when nothing is. */
  bring: { amount: number; by: string; first: number } | null;
  until: string;
}

/** The days ahead with the ticked choices done. `bring` ticked is what is missing arriving the day it is needed. */
export function whatIf(c: Cover, usual: number | null, choices: readonly Choice[], picked: ReadonlySet<string>): WhatIf {
  const until = lookTo(c);
  const on = choices.filter((x) => picked.has(x.key));
  const is = (b: AheadBill, x: AheadBill) => b.src?.id === x.src?.id && b.on === x.on && b.name === x.name;
  const bills = aheadOf(c).flatMap((b): AheadBill[] => {
    for (const x of on) {
      // Cancelled is cancelled for the turns after it too.
      if (x.kind === 'drop' && (is(b, x.bill) || (x.bill.src?.every && b.on > x.bill.on && b.amount === x.bill.amount && sameBillName(b.name, x.bill.name)))) return [];
      if (x.kind === 'move' && is(b, x.bill)) return [{ ...b, on: x.to }];
    }
    return [b];
  });
  const comes = on.reduce((a, x) => a + (x.kind === 'debtor' ? x.debtor.amount : 0), 0);

  const walk = (extra: { on: string; amount: number } | null) => {
    const days: WhatIf['days'] = [];
    let left = c.balance;
    for (let d = c.today; d <= until; d = addDay(d, 1)) {
      // Today's spending is already out of the balance: only what a usual day still has to come.
      left -= usual == null ? 0 : d === c.today ? Math.max(0, usual - c.spentToday) : usual;
      // Somebody asked today is counted on the day it is needed, and not as money already here.
      if (d === c.on) left += comes;
      if (extra && d === extra.on) left += extra.amount;
      left -= bills.reduce((a, b) => a + (b.on === d ? b.amount : 0), 0);
      left = round2(left);
      days.push({ on: d, left });
    }
    const at = days.find((x) => x.left < -0.005);
    return { days, breaks: at ? { on: at.on, short: round2(-at.left), bills: bills.filter((b) => b.on === at.on).sort((a, b) => b.amount - a.amount) } : null };
  };

  const now = walk(null);
  const low = Math.min(...now.days.map((d) => d.left));
  const bring = now.breaks ? { amount: Math.ceil(-low - 1e-9), by: now.breaks.on, first: Math.ceil(now.breaks.short - 1e-9) } : null;
  if (bring && picked.has(BRING)) return { ...walk({ on: bring.by, amount: bring.amount }), bring, until };
  return { ...now, bring, until };
}

/* ─── Saying it ───────────────────────────────────────────────────────────── */

export type Tone = 'needs' | 'blue' | 'ok';

/** The headline over the line: the gap as Today and Money say it, until something is ticked; then what that came to. */
export function whatIfTitle(c: Cover, w: WhatIf, any: boolean): { kick: string; tone: Tone; title: string } {
  if (!any) return { kick: 'Needs you', tone: 'needs', title: coverTitle(c) };
  if (!w.breaks) return { kick: 'That works', tone: 'ok', title: `You make it to ${dayLabel(w.until)}.` };
  const { on, short, bills } = w.breaks;
  const better = !!c.on && on > c.on;
  const kick = better ? 'Better' : 'Not enough yet';
  const tone: Tone = better ? 'blue' : 'needs';
  // No bill on the day: it is the days themselves that used it up, and naming a sum "short" for nothing would be a riddle.
  if (!bills.length) return { kick, tone, title: `At your usual spending, the money runs out ${onDay(on, c.today)}.` };
  const gap = `${coverMoney(short, c.currency, 'up')} short for ${billsWords({ ...c, bills })}`;
  return { kick, tone, title: better ? `You’re OK until ${dayWord(on, c.today)}. Then you’re ${gap}.` : `Still ${gap} ${onDay(on, c.today)}.` };
}

/** Under the line: what it counts, and what it does not. */
export function countsLine(c: Cover, usual: number | null): string {
  return usual == null
    ? 'Bills only. Food is not counted yet.'
    : `Bills, and your usual ${coverMoney(usual, c.currency)} a day.`;
}

/** Who is asked about a bill: "your landlord", "Juan", or nobody the app knows a name for. */
export function askedOf(b: { name: string; owed: boolean }): string | null {
  return isRent(b.name) ? 'your landlord' : b.owed ? first(b.name) : null;
}
/** The bill in a sentence: "rent" whatever the row is called, else its own name. */
const billSaid = (name: string) => (isRent(name) ? 'rent' : billWord(name));

/** What a debtor owes, in the money they owe it in. */
export const debtorSum = (d: Debtor, c: Cover) => (d.own ? bookMoney(d.own.amount, d.own.currency) : bookMoney(d.amount, c.currency));

/** A choice as its row reads, and the smaller line under it. */
export function choiceWords(x: Choice, c: Cover): { title: string; sub: string } {
  if (x.kind === 'debtor') {
    const d = x.debtor;
    const late = d.due && d.due < c.today;
    return {
      title: `Ask ${first(d.name)} for ${debtorSum(d, c)}`,
      sub: !d.due ? 'Owes you this, with no date on it' : late ? `Was due ${onDay(d.due, c.today)}` : d.due === c.today ? 'Due today' : `Not due until ${dayWord(d.due, c.today)}`,
    };
  }
  const sum = coverMoney(x.bill.amount, c.currency, 'up');
  if (x.kind === 'move') {
    const last = x.last == null ? '' : x.last ? '. Last time: yes' : '. Last time: no';
    return {
      title: x.bill.owed && !isRent(x.bill.name) ? `Ask ${first(x.bill.name)} for ${MOVE_DAYS} more days` : `Ask for ${MOVE_DAYS} more days on ${billSaid(x.bill.name)}`,
      sub: `${sum} moves to ${dayLabel(x.to)}${last}`,
    };
  }
  return { title: `${x.bill.src?.every ? 'Cancel' : 'Leave out'} ${billWord(x.bill.name)}`, sub: `Keeps ${sum} ${onDay(x.bill.on, c.today)}` };
}

/** What is still missing, as the last row: all of it, and how much of that cannot wait. */
export function bringWords(w: WhatIf, c: Cover): { title: string; sub: string } | null {
  if (!w.bring) return null;
  const { amount, by, first: now } = w.bring;
  const more = amount > now;
  return {
    title: `Bring in ${bookMoney(amount, c.currency)} by ${dayWord(more ? w.until : by, c.today)}`,
    sub: more ? `${bookMoney(now, c.currency)} of it by ${dayWord(by, c.today)}` : 'What is still missing',
  };
}

/** The step's own headline: "Ask your landlord for 7 more days." */
export function moveTitle(b: { name: string; owed: boolean }): string {
  const who = askedOf(b);
  return who ? `Ask ${who} for ${MOVE_DAYS} more days.` : `Ask for ${MOVE_DAYS} more days on ${billSaid(b.name)}.`;
}

/** "on 10 Jan", "on Sunday": the days as somebody writes them. */
const when = (on: string, today: string) => onDay(on, today);

/**
 * The message about a bill, for the person to change and send themselves
 * (invariant 4). It asks, gives the day, and explains nothing: why they are
 * short is theirs to tell.
 */
export function moveMessage(b: AheadBill, to: string, c: Cover): string {
  const sum = b.own ? bookMoney(b.own.amount, b.own.currency) : bookMoney(b.amount, c.currency);
  const day = when(to, c.today);
  const from = dayWord(b.on, c.today);
  const old = /^\d/.test(from) ? `the ${Number(b.on.slice(8))}${nth(Number(b.on.slice(8)))}` : from;
  if (b.owed && !isRent(b.name)) {
    return b.overdue
      ? `Hi ${first(b.name)}, I still owe you ${sum}. Could I send it ${day}? Thank you.`
      : `Hi ${first(b.name)}, could I pay back the ${sum} ${day} instead of ${old}? Thank you.`;
  }
  return `Hi, could I pay the ${billSaid(b.name)}${isRent(b.name) ? '' : ' bill'} (${sum}) ${day} instead of ${old}? Thank you.`;
}
const nth = (n: number) => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

/* ─── What they said ──────────────────────────────────────────────────────── */

/** The bill asked about and not heard back on: the newest, while the day it would move to is still ahead. */
export function waitingAsk(asks: readonly BillAsk[] | undefined, today: string): BillAsk | null {
  return (asks ?? []).find((a) => a.yes == null && a.to > today && daysBetween(a.on, today) <= MOVE_DAYS) ?? null;
}
const askBill = (a: BillAsk) => ({ name: a.name, owed: a.src.kind === 'debt' });
/** "Did your landlord say yes?" */
export function replyTitle(a: BillAsk): string {
  const who = askedOf(askBill(a));
  return who ? `Did ${who} say yes?` : `Did they say yes about ${billSaid(a.name)}?`;
}
/** The bill as the start of a sentence: "Rent moves to 10 Jan". */
export const replyBill = (a: BillAsk) => (a.src.kind === 'debt' && !isRent(a.name) ? `What you owe ${first(a.name)}` : cap(billSaid(a.name)));
