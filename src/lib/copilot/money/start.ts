// src/lib/copilot/money/start.ts
// The three answers the first card needs: what you have, what is due next, who
// owes you. Asked once, in that order, when somebody opens the app for the first
// time — and the bill again from Today, whenever nothing is known to be due.
//
// The old first run asked for an offer, a goal and a segment, then went looking
// for businesses for minutes. Somebody who opened the app because rent is on
// Sunday was a customer of none of that. This is a name, three
// answers and a sum.
//
// Each answer becomes the row the Money tab already keeps — the balance, an
// upcoming move that repeats, a debt owed to them — so there is nothing here to
// keep in step with it later.
//
// Pure. The onboard route and bookstore.ts do the writing.

import { addDay } from './ledger';
import { toCode } from './fx';

/** The bills most people have, and the category the book files each under. */
export const BILL_KINDS: ReadonlyArray<{ name: string; category: string | null }> = [
  { name: 'Rent', category: 'Housing' }, { name: 'Internet', category: 'Utilities' }, { name: 'Electricity', category: 'Utilities' },
  { name: 'Water', category: 'Utilities' }, { name: 'Phone', category: 'Utilities' }, { name: 'Loan', category: null },
];
export const BILL_NAME_MAX = 60;

export interface BillInput { name: string; amount: string | number; on: string; monthly: boolean }
export interface OwesInput { name: string; amount: string | number; due_on: string | null }

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(/,/g, '')) : NaN);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * A bill as the upcoming move the book takes (bookstore.ts addEntry). From
 * tomorrow on: a move on today is spent already, and a bill due today that is
 * not paid yet would come off the balance as if it were.
 */
export function billEntry(v: BillInput, today: string): { kind: 'out'; amount: number; on: string; category: string | null; note: string; repeat: 'month' | null } {
  const name = text(v.name, BILL_NAME_MAX);
  if (!name) throw new Error('What is the bill for?');
  const amount = num(v.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('How much is the bill?');
  if (!isDay(v.on)) throw new Error('When is it due?');
  if (v.on <= today) throw new Error('Pick the day it is next due, from tomorrow on. If you paid it today, log it as spent.');
  return { kind: 'out', amount: Math.round(amount * 100) / 100, on: v.on, category: BILL_KINDS.find((b) => b.name.toLowerCase() === name.toLowerCase())?.category ?? null, note: name, repeat: v.monthly ? 'month' : null };
}

export interface MoneyStart {
  /** Asked because every message the app drafts is signed with it, and there is nowhere else to say it. */
  name: string;
  email?: string;
  timezone: string;
  currency: string;
  balance: number;
  bill: ReturnType<typeof billEntry> | null;
  owed: { name: string; amount: number; due_on: string | null } | null;
}

/** What the first run sends, checked. Throws the sentence the screen shows; the balance is the one thing it cannot do without. */
export function parseMoneyStart(body: unknown, today: (timezone: string) => string): MoneyStart {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = text(b.name, 80);
  if (!name) throw new Error('What should I call you?');
  const timezone = zone(b.timezone);
  const currency = toCode(text(b.currency, 8));
  if (!currency || !/^[A-Z]{3}$/.test(currency)) throw new Error('Which currency do you spend in?');
  const balance = num(b.balance);
  if (!Number.isFinite(balance) || Math.abs(balance) >= 1e10) throw new Error('Type what you have as a number.');
  const email = text(b.email, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('That email does not look right');
  const bill = b.bill && typeof b.bill === 'object' ? billEntry(b.bill as BillInput, today(timezone)) : null;
  const o = b.owed && typeof b.owed === 'object' ? (b.owed as Record<string, unknown>) : null;
  let owed: MoneyStart['owed'] = null;
  if (o) {
    const who = text(o.name, 120);
    const amount = num(o.amount);
    if (!who) throw new Error('Who owes you?');
    if (!Number.isFinite(amount) || amount <= 0) throw new Error(`How much does ${who} owe you?`);
    owed = { name: who, amount: Math.round(amount * 100) / 100, due_on: isDay(o.due_on) ? o.due_on : null };
  }
  return { name, ...(email ? { email } : {}), timezone, currency, balance: Math.round(balance * 100) / 100, bill, owed };
}

/** A zone the server knows too: one it does not would throw on every "today" after. */
function zone(v: unknown): string {
  const z = text(v, 60);
  if (!z) return 'UTC';
  try { new Intl.DateTimeFormat('en-CA', { timeZone: z }); return z; } catch { return 'UTC'; }
}

/** The days a bill is most often due, offered beside the date field: the next 1st, 5th, 15th and 30th. */
export function dueChips(today: string): Array<{ on: string; label: string }> {
  const out: Array<{ on: string; label: string }> = [];
  for (let k = 1; k <= 31 && out.length < 4; k++) {
    const on = addDay(today, k);
    const d = Number(on.slice(8, 10));
    if (d === 1 || d === 5 || d === 15 || d === 30) out.push({ on, label: `The ${d}${d === 1 ? 'st' : 'th'}` });
  }
  return out;
}
