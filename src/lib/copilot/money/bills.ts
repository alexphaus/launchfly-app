// src/lib/copilot/money/bills.ts
// Everything known to be leaving, each on its own day: one list, read by how
// long the money lasts (lasts.ts) and by what is safe to spend (book.ts).
//
// They had a list each. Safe-to-spend saw only what was logged ahead by hand, so
// a rent paid every month for a year and a debt due on Friday were both money it
// called safe, under a heading that had already taken them off. Two figures on
// one screen cannot disagree about what is due.
//
// Four sources, each counted once:
//   pending    a move logged for a day still to come
//   repeats    the same, carried past the one row written ahead
//   rhythms    a bill found in the rows (ledger.ts recurringOut)
//   debts      money owed by name (obligations.ts), what is left of it
//
// Pure: no DB, no network. copilot-core.test.ts holds it.

import type { Obligation } from '../obligations';
import { nextRepeat, parseRepeat, type Repeat } from './book';
import { latestRate, rateOn, toCode, type FxTable } from './fx';
import { addDay, daysBetween, type LedgerTx, type Recurring } from './ledger';
import { rowKey } from './statement';

/** How far an amount may drift and still be the same bill. */
const SAME_BILL = 0.2;

export type BillRule = Repeat | 'fortnight' | null;
/**
 * What a bill is behind its amount, so that one can be moved or taken out where
 * it really is (bookstore.ts moveBill): a row in the book, a debt, or a rhythm,
 * which is no row at all and is named by its payee's key. `every` is the row's
 * own repeat, kept when an earlier turn has lost its rule to a later one.
 */
export interface BillSource { kind: 'row' | 'debt' | 'rhythm'; id: string; every: 'week' | 'fortnight' | 'month' | null }
export interface Bill { on: string; amount: number; key: string; name: string; rule: BillRule; src?: BillSource }
/** One bill on one day. `src` only on the turn that is there to change: the ones after it are this one carried forward. */
export interface BillDue { on: string; amount: number; name: string; src?: BillSource }

export interface BillsInput {
  /** The currency the amounts come out in, a code. */
  currency: string;
  fx: FxTable;
  txs: LedgerTx[];
  /** The repeat rule of each pending row that has one, by row id. */
  repeats: Record<string, string>;
  /** Rhythms found in the rows, in `currency`. */
  recurring: Recurring[];
  obligations: ReadonlyArray<Pick<Obligation, 'direction' | 'status' | 'amount' | 'currency' | 'due_on' | 'counterparty'> & { id?: string }>;
  /** The person's own accounts: money moved, not spent. */
  own: ReadonlySet<string>;
  nameOf: (key: string) => string;
  today: string;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * SAME_BILL;
export const sameBill = (a: { key: string; amount: number }, b: { key: string; amount: number }) => a.key === b.key && near(a.amount, b.amount);
const sameRule = (a: BillRule, b: BillRule) => JSON.stringify(a) === JSON.stringify(b);
const after = (rule: Repeat | 'fortnight', on: string) => (rule === 'fortnight' ? addDay(on, 14) : nextRepeat(rule, on));

/** An amount on a day, in `to`; null with no currency or no rate. A day still to come is at the newest rate. */
export function amountIn(fx: FxTable, to: string, today: string) {
  return (amount: number, currency: string | null, on: string): number | null => {
    const code = toCode(currency);
    if (!code) return null;
    if (code === to) return amount;
    const r = on > today ? latestRate(fx, code, to) : rateOn(fx, code, to, on);
    return r ? amount * r.rate : null;
  };
}

/** The bills, the ones among them that are debts, and what is owed with no date: real, and on no day, so in neither figure and said beside them. */
export function billsAhead(input: BillsInput): { bills: Bill[]; debts: Bill[]; undated: number } {
  const { today } = input;
  const into = amountIn(input.fx, input.currency, today);
  const tomorrow = addDay(today, 1);

  const planned: Bill[] = [];
  for (const t of input.txs) {
    if (t.amount >= 0 || t.on <= today || input.own.has(t.key)) continue;
    const amount = into(-t.amount, t.currency, t.on);
    const rule = parseRepeat(input.repeats[t.id]);
    // A row off a statement stays as the file said, so there is nothing to offer to change about it.
    const src: BillSource | undefined = t.book && !t.owed ? { kind: 'row', id: t.id, every: rule?.every ?? null } : undefined;
    if (amount != null) planned.push({ on: t.on, amount, key: t.key, name: input.nameOf(t.key), rule, ...(src ? { src } : {}) });
  }
  // A repeat is carried forward from its latest pending row: an earlier one of the same series would carry it twice.
  const bills: Bill[] = [];
  for (const p of [...planned].sort((a, b) => b.on.localeCompare(a.on))) {
    const twin = p.rule ? bills.find((b) => b.rule && sameBill(b, p) && sameRule(b.rule, p.rule)) : undefined;
    // The nightly pass and a load can both have written the same one.
    if (twin && twin.on === p.on) continue;
    bills.push(twin ? { ...p, rule: null } : p);
  }

  // A rhythm in the rows, unless the person already repeats it in the book.
  // Its next day already gone is late, not cancelled: due tomorrow.
  for (const r of input.recurring) {
    if (input.own.has(r.key) || bills.some((b) => b.rule && sameBill(b, r))) continue;
    const rule: BillRule = r.every === 'week' ? { every: 'week' } : r.every === 'fortnight' ? 'fortnight' : { every: 'month', day: Number(r.last.slice(8, 10)) };
    let on = r.next <= today ? tomorrow : r.next;
    // The same bill already logged ahead by hand is this turn of it.
    const ahead = bills.find((b) => !b.rule && sameBill(b, r) && Math.abs(daysBetween(b.on, on)) <= 7);
    if (ahead) on = after(rule, ahead.on);
    bills.push({ on, amount: r.amount, key: r.key, name: r.name, rule, src: { kind: 'rhythm', id: r.key, every: r.every } });
  }

  // A debt is the same as a bill above only under the same name, and one bill
  // answers for one debt: two people owed the same sum are owed it twice.
  let undated = 0;
  const debts: Bill[] = [];
  const free = new Set(bills);
  for (const o of input.obligations) {
    if (o.direction !== 'out' || o.status !== 'open') continue;
    const amount = o.currency ? into(o.amount, o.currency, tomorrow) : o.amount;
    if (amount == null) continue;
    if (!o.due_on) { undated += amount; continue; }
    // Overdue is still owed, however long ago: due tomorrow.
    const on = o.due_on <= today ? tomorrow : o.due_on;
    const key = rowKey({ description: o.counterparty, counterparty: null });
    const twin = [...free].find((b) => sameBill(b, { key, amount }) && Math.abs(daysBetween(b.on, on)) <= 3);
    if (twin) { free.delete(twin); continue; }
    debts.push({ on, amount, key, name: o.counterparty, rule: null, ...(o.id ? { src: { kind: 'debt' as const, id: o.id, every: null } } : {}) });
  }
  return { bills: [...bills, ...debts], debts, undated };
}

/** Each bill on each day it falls, after today and up to `last`, soonest first. */
export function billsDue(bills: Bill[], today: string, last: string): BillDue[] {
  const out: BillDue[] = [];
  for (const b of bills) {
    for (let on = b.on; on <= last; on = after(b.rule, on)) {
      if (on > today) out.push({ on, amount: b.amount, name: b.name, ...(b.src && on === b.on ? { src: b.src } : {}) });
      if (!b.rule) break;
    }
  }
  return out.sort((a, b) => a.on.localeCompare(b.on));
}
