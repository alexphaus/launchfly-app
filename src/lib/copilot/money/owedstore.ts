// src/lib/copilot/money/owedstore.ts
// Debts, their payments, and every bill ahead, read for the Money tab and for
// everything else that reads a debt (owed.ts and bills.ts compute from them).
// The writes are the book's (bookstore.ts): a payment is a move in it.

import { copilotDb, describeDbError } from '../db';
import type { Obligation } from '../obligations';
import type { Finance } from '../types';
import { billsAhead, billsDue, type BillDue } from './bills';
import { SAFE_DAYS } from './book';
import { MOVE_ROOM } from './cover';
import { mainCurrency, ratesNeeded, toCode, type FxTable } from './fx';
import { loadRates } from './fxstore';
import { addDay, moneyRead, type LedgerTx } from './ledger';
import { lessPaid, owedOf, type OwedPayment } from './owed';
import { displayName } from './statement';
import { isMissingColumn, isMissingTable, loadMoneyRows, moneyGoals, pendingRepeats } from './store';

const PAGE = 1000;
export const OWED_COLS = 'id, direction, counterparty, amount, currency, due_on, status, note, settled_at, created_at';
/** Open debts read at most. */
const OWED_MAX = 200;

/** Every payment on a debt, or on all of them. Throws when unreadable: a payment missed is a debt overstated. */
export async function loadPayments(profileId: string, debt?: string): Promise<OwedPayment[]> {
  const read = async (cols: string) => {
    const rows: Array<Record<string, unknown>> = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await copilotDb().from('copilot_transactions').select(cols)
        .eq('profile_id', profileId).like('fingerprint', `book:%:owed:${debt ?? '%'}`)
        .order('id', { ascending: true }).range(from, from + PAGE - 1);
      if (error) return { rows, error };
      rows.push(...((data ?? []) as unknown as Array<Record<string, unknown>>));
      if ((data ?? []).length < PAGE) return { rows, error: null };
    }
  };
  // The typed amount is 20261002's: without it every payment is in the book's own currency.
  let got = await read('fingerprint, amount, currency, entered_amount, entered_currency');
  if (got.error && isMissingColumn(got.error)) got = await read('fingerprint, amount, currency');
  if (got.error) {
    if (isMissingTable(got.error)) return [];
    throw new Error(describeDbError(got.error, 'Could not read what was paid of your debts.'));
  }
  return got.rows.flatMap((r) => {
    const fingerprint = String(r.fingerprint);
    const owed = owedOf(fingerprint);
    return owed ? [{
      debt: owed, move: fingerprint.split(':')[1], amount: Number(r.amount), currency: (r.currency as string | null) ?? null,
      entered: r.entered_amount != null && r.entered_currency ? { amount: Number(r.entered_amount), currency: String(r.entered_currency) } : null,
    }] : [];
  });
}

/** Open debts at what is left of them. `ready` is false before 20260914. Throws when unreadable. */
export async function loadOwed(profileId: string): Promise<{ ready: boolean; rows: Obligation[] }> {
  const [debts, payments] = await Promise.all([
    copilotDb().from('copilot_obligations').select(OWED_COLS).eq('profile_id', profileId).eq('status', 'open')
      .order('due_on', { ascending: true, nullsFirst: false }).limit(OWED_MAX),
    loadPayments(profileId),
  ]);
  if (debts.error) {
    if (isMissingTable(debts.error)) return { ready: false, rows: [] };
    throw new Error(describeDbError(debts.error, 'Could not read your debts.'));
  }
  const rows = ((debts.data ?? []) as unknown as Obligation[]).map((o) => ({ ...o, amount: Number(o.amount) }));
  return { ready: true, rows: lessPaid(rows, payments) };
}

export interface Ahead {
  /** What is due inside safe-to-spend's days, in the book's currency. */
  due: BillDue[];
  /** The same and a little past it: a bill put off by a week has to land somewhere still looked at, or moving it reads as paying it (whatif.ts). */
  further: BillDue[];
  /** Owed with no date, in the book's currency. */
  undated: number;
  owed: Obligation[];
  owedReady: boolean;
  /** The main currency: what a debt that names none is in. */
  main: string;
  fx: FxTable;
  txs: LedgerTx[];
}

/**
 * Every bill in the days safe-to-spend covers, in the book's currency: the same
 * rows, rhythms and debts, through the same code, as how long the money lasts
 * (store.ts loadHome). All read at once; the rates after them only when
 * something is in another currency.
 */
export async function loadAhead(profileId: string, finance: Finance | null | undefined, currency: string, today: string): Promise<Ahead> {
  const [rows, repeats, owed, goals] = await Promise.all([loadMoneyRows(profileId), pendingRepeats(profileId, today), loadOwed(profileId), moneyGoals(profileId)]);
  if (rows.unreadable) throw new Error(rows.unreadable);
  const main = mainCurrency(finance, goals);
  const debts = owed.rows.map((o) => ({ ...o, currency: toCode(o.currency) ?? main }));
  const fx = await loadRates(ratesNeeded({ main: currency, txs: rows.txs, typed: debts.map((o) => o.currency), today }), today);
  const read = rows.txs.length
    ? moneyRead({ txs: rows.txs, payees: rows.payees, accounts: [], today, currency, main: currency, fx: fx.table, fxMissing: fx.missing })
    : null;
  const names = new Map(rows.payees.map((p) => [p.key, p.name]));
  const { bills, undated } = billsAhead({
    currency, fx: fx.table, txs: rows.txs, repeats, today,
    recurring: read?.inMain ? read.recurring : [],
    obligations: debts,
    own: new Set(rows.payees.filter((p) => p.role === 'self').map((p) => p.key)),
    nameOf: (key) => names.get(key) || displayName(key),
  });
  return { due: billsDue(bills, today, addDay(today, SAFE_DAYS - 1)), further: billsDue(bills, today, addDay(today, SAFE_DAYS - 1 + MOVE_ROOM)), undated, owed: owed.rows, owedReady: owed.ready, main, fx: fx.table, txs: rows.txs };
}
