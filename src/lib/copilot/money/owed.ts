// src/lib/copilot/money/owed.ts
// A debt and what has been paid of it.
//
// A payment is an ordinary logged move — it comes off the balance, it is in the
// list, it can be corrected or deleted there — whose fingerprint names the debt:
// 'book:<move>:owed:<debt>'. What is left is the debt less those rows, added up
// each time and stored nowhere, so a payment corrected in the list corrects the
// debt with no second write to go missing. It needs no column of its own, and
// the fingerprint is what already makes sending one twice a single row.
//
// Pure. The reads and writes are in owedstore.ts.

import type { Obligation } from '../obligations';
import { latestRate, toCode, type FxTable } from './fx';
import { daysBetween } from './ledger';

const round2 = (n: number) => Math.round(n * 100) / 100;

export const owedFingerprint = (move: string, debt: string) => `book:${move}:owed:${debt}`;
/** The debt a row pays, or null for every other row. */
export function owedOf(fingerprint: string | null | undefined): string | null {
  return /^book:[^:]+:owed:([^:]+)$/.exec(fingerprint ?? '')?.[1] ?? null;
}

/** What the book calls a payment's category: not one the picker offers (bookCategories), since logging it by hand would pay nothing off. */
export const OWED_CATEGORY = { out: 'Debt', in: 'Paid back' } as const;

export interface OwedPayment {
  debt: string;
  /** The phone's id for the move, so one sent twice is known. */
  move: string;
  /** As booked, signed. */
  amount: number;
  currency: string | null;
  /** As typed, when that was in another currency than the book's. */
  entered: { amount: number; currency: string } | null;
}

/** What one payment was in the debt's currency; null when it was in neither. */
export function paidIn(p: Pick<OwedPayment, 'amount' | 'currency' | 'entered'>, currency: string): number | null {
  if (p.entered && toCode(p.entered.currency) === currency) return Math.abs(p.entered.amount);
  return toCode(p.currency) === currency ? Math.abs(p.amount) : null;
}

export function paidOf(debt: Pick<Obligation, 'id' | 'currency'>, payments: OwedPayment[]): number {
  const code = toCode(debt.currency);
  if (!code) return 0;
  return round2(payments.filter((p) => p.debt === debt.id).reduce((a, p) => a + (paidIn(p, code) ?? 0), 0));
}

/**
 * Open debts at what is left of them, so that everything that reads an amount —
 * the brief, a card on Decide, the forecast — reads what is still owed. One
 * paid in full is gone from the list even if closing it failed.
 */
export function lessPaid(rows: Obligation[], payments: OwedPayment[]): Obligation[] {
  return rows.flatMap((o) => {
    const paid = paidOf(o, payments);
    const left = round2(o.amount - paid);
    return left > 0 ? [{ ...o, amount: left, total: o.amount, paid }] : [];
  });
}

/** What a debt's status should be after its payments changed; null to leave it as it is. */
export function statusAfter(debt: Pick<Obligation, 'amount' | 'status'>, was: number, now: number): 'settled' | 'open' | null {
  if (debt.status === 'open' && now >= debt.amount) return 'settled';
  // Reopened only when payments were what closed it, not when the person did.
  if (debt.status === 'settled' && was >= debt.amount && now < debt.amount) return 'open';
  return null;
}

/* ─── The screen ──────────────────────────────────────────────────────────── */

export interface OwedLine {
  id: string;
  direction: 'in' | 'out';
  name: string;
  /** The debt's own currency, a code. */
  currency: string;
  total: number;
  paid: number;
  left: number;
  due: string | null;
  /** Days past its date; 0 when it is not. */
  late: number;
  note: string | null;
  /** `left` in the currency on screen; null with no rate, and then in no total. */
  shown: number | null;
}

export interface OwedView {
  /** You owe first, then owed to you; soonest first, undated last. */
  lines: OwedLine[];
  /** In the currency on screen. */
  out: number;
  in: number;
}

export function owedView(rows: Obligation[], opts: { main: string; view: string; fx: FxTable; today: string }): OwedView {
  const lines = rows.map((o): OwedLine => {
    const currency = toCode(o.currency) ?? opts.main;
    const rate = latestRate(opts.fx, currency, opts.view);
    return {
      id: o.id, direction: o.direction, name: o.counterparty, currency,
      total: o.total ?? o.amount, paid: o.paid ?? 0, left: o.amount,
      due: o.due_on, late: o.due_on ? Math.max(0, daysBetween(o.due_on, opts.today)) : 0, note: o.note,
      shown: rate ? round2(o.amount * rate.rate) : null,
    };
  }).sort((a, b) => (a.direction === b.direction ? (a.due ?? '9').localeCompare(b.due ?? '9') || b.left - a.left : a.direction === 'out' ? -1 : 1));
  const sum = (d: 'in' | 'out') => round2(lines.filter((l) => l.direction === d).reduce((a, l) => a + (l.shown ?? 0), 0));
  return { lines, out: sum('out'), in: sum('in') };
}

/** A debt as the form sends it, checked. Throws a sentence for the sheet. */
export function checkOwed(input: Record<string, unknown>): { direction: 'in' | 'out'; counterparty: string; amount: number; currency: string; due_on: string | null; note: string | null } {
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : null);
  const direction = input.direction === 'in' ? 'in' : input.direction === 'out' ? 'out' : null;
  if (!direction) throw new Error('Do you owe it, or is it owed to you?');
  const counterparty = text(input.name, 120);
  if (!counterparty) throw new Error('Who is it with?');
  const amount = round2(typeof input.amount === 'number' ? input.amount : typeof input.amount === 'string' ? Number(input.amount.replace(/,/g, '')) : NaN);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Type an amount above zero.');
  if (amount >= 1e9) throw new Error('That amount is too large.');
  const currency = toCode(typeof input.currency === 'string' ? input.currency : null);
  if (!currency || !/^[A-Z]{3}$/.test(currency)) throw new Error('Which currency is it in?');
  const d = input.due_on;
  // Round-tripped: Date.parse takes 31 February and calls it March.
  const real = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toJSON()?.slice(0, 10) === d;
  if (d != null && d !== '' && !real) throw new Error('Pick a real date, or leave it without one.');
  return { direction, counterparty, amount, currency, due_on: real ? (d as string) : null, note: text(input.note, 300) };
}
