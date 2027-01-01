// src/lib/copilot/money/store.ts
// Data access for money read from the bank: statements in, rows out, and the
// numbers the rest of the app reads kept in step with them.
//
// Every function takes a profileId already authenticated by the session cookie,
// like ../store.ts. The arithmetic is in statement.ts and ledger.ts, where the
// tests reach it; this file only reads and writes rows.
//
// Two rules the whole file keeps:
//
//   A missing table is the unapplied 20260929, reported as `ready: false` — the
//   sheet says the feature is not set up — never as an account with no
//   statements. Any other failed read is said as unreadable (invariant 13).
//
//   Nothing a reading proposes is used until it has proved itself or the person
//   has looked: a `review` import keeps its rows in `pending`, and only
//   confirmImport moves them into copilot_transactions.

import { getProfile, logEvent } from '../base';
import { copilotDb, describeDbError, todayIso } from '../db';
import { recordOutcome } from '../outcomes';
import type { Finance, Profile } from '../types';
import {
  WIN_MATCH_DAYS, WIN_RECORD_DAYS, dayLabel, financeFromRead, financeMark, financeWithoutStatements, importView, matchWin, moneyRead, moneyText, statementAt,
  winsToRecord, type AccountBalance, type LedgerTx, type MoneyImport, type MoneyRead, type Payee, type PayeeRole,
} from './ledger';
import { anchorOf, bookBalance, type BookAnchor } from './book';
import { latestRate, mainCurrency, rateLine, rateOn, ratesNeeded, toCode } from './fx';
import { loadRates, type LoadedRates } from './fxstore';
import { owedOf } from './owed';
import {
  accountKey, cents, checkBalances, displayName, rowFingerprints, rowKey,
  type BalanceCheck, type Statement, type StatementFormat, type StatementRow,
} from './statement';

/**
 * A request the person's own data refuses — a payer not on their statements, a
 * business not theirs, a statement not waiting on them. A 400, not a 500: the
 * server is fine, the answer is no.
 */
export class MoneyRefusal extends Error {}

const IMPORT_COLS = 'id, file_name, format, method, status, balance_check, check_detail, currency, period_start, period_end, rows_found, rows_new, rows_dropped, skipped, total_in, total_out, error, note, started_at, finished_at';
/** A year and a month of rows: the read says "last 12 months", and the extra month keeps a bill's rhythm visible across the edge. */
const TX_READ_DAYS = 400;
/** Rows read at most. Past this the oldest fall out of the read, never the newest. */
const TX_READ_MAX = 6000;
/** PostgREST returns at most this many rows a request on Supabase, so reads and writes go in pages of it. */
const PAGE = 1000;

export interface MoneyRows {
  ready: boolean;
  imports: MoneyImport[];
  txs: LedgerTx[];
  payees: Payee[];
  accounts: AccountBalance[];
  unreadable: string | null;
}

type DbError = { code?: string; message?: string } | null;

/** 42703 from Postgres, PGRST204 from PostgREST's schema cache: a column a later migration adds is not there yet. */
export function isMissingColumn(e: DbError): boolean {
  return !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(e.message ?? ''));
}

/** 42P01 from Postgres, PGRST205 from a PostgREST that has not seen the table. Both mean 20260929 is not in. */
export function isMissingTable(e: DbError): boolean {
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table/i.test(e.message ?? ''));
}

const accountLabel = (a: { label?: string | null; institution?: string | null; mask?: string | null }) =>
  a.label || [a.institution, a.mask ? `••${a.mask}` : null].filter(Boolean).join(' ') || 'Your statements';

/** Everything the money read is computed from. Never throws. */
export async function loadMoneyRows(profileId: string, now = new Date()): Promise<MoneyRows> {
  const db = copilotDb();
  const since = new Date(now.getTime() - TX_READ_DAYS * 86_400_000).toISOString().slice(0, 10);
  const empty: MoneyRows = { ready: true, imports: [], txs: [], payees: [], accounts: [], unreadable: null };

  const txRead = (async (): Promise<{ rows: Array<Record<string, unknown>>; error: DbError }> => {
    const rows: Array<Record<string, unknown>> = [];
    for (let from = 0; from < TX_READ_MAX; from += PAGE) {
      const { data, error } = await db.from('copilot_transactions')
        .select('id, posted_on, amount, currency, counterparty_key, account_id, outcome_id, description, created_at, fingerprint')
        .eq('profile_id', profileId).gte('posted_on', since)
        .order('posted_on', { ascending: false }).order('id', { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) return { rows, error };
      rows.push(...((data ?? []) as Array<Record<string, unknown>>));
      if ((data ?? []).length < PAGE) break;
    }
    return { rows, error: null };
  })();

  const [imp, tx, cp, acc] = await Promise.all([
    db.from('copilot_money_imports').select(IMPORT_COLS).eq('profile_id', profileId).order('started_at', { ascending: false }).limit(12),
    txRead,
    db.from('copilot_counterparties').select('key, name, role, opportunity_id').eq('profile_id', profileId).limit(PAGE),
    db.from('copilot_money_accounts').select('id, provider, label, institution, mask, currency, balance, balance_on').eq('profile_id', profileId),
  ]);
  const errors = [imp.error, tx.error, cp.error, acc.error] as DbError[];
  if (errors.some(isMissingTable)) return { ...empty, ready: false };
  const failed = errors.find((e) => e);
  if (failed) return { ...empty, unreadable: describeDbError(failed, 'Could not read your statements.') };

  return {
    ready: true,
    imports: ((imp.data ?? []) as Array<Record<string, unknown>>).map((r) => importView(r, now)),
    txs: tx.rows.map((r) => ({
      id: String(r.id),
      on: String(r.posted_on).slice(0, 10),
      amount: Number(r.amount),
      currency: (r.currency as string | null) ?? null,
      key: String(r.counterparty_key),
      accountId: (r.account_id as string | null) ?? null,
      outcomeId: (r.outcome_id as string | null) ?? null,
      description: (r.description as string | null) ?? undefined,
      createdAt: r.created_at ? String(r.created_at) : undefined,
      // Logged in the Money tab, not read off a file: only these move the book's balance.
      book: /^(book|repeat):/.test(String(r.fingerprint ?? '')),
      owed: !!owedOf(r.fingerprint as string | null),
    })),
    payees: ((cp.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      key: String(r.key),
      name: String(r.name || displayName(String(r.key))),
      role: (['client', 'employer', 'self', 'other'] as const).find((x) => x === r.role) ?? null,
      opportunityId: (r.opportunity_id as string | null) ?? null,
    })),
    // The money book prints no balance of its own: its balance is the finance
    // row's (book.ts), and counted here as an account without one it made every
    // read say "type your cash" beside a cash the person keeps to the peso.
    accounts: ((acc.data ?? []) as Array<Record<string, unknown>>).filter((r) => r.provider !== 'book').map((r) => ({
      id: String(r.id),
      label: accountLabel(r as { label?: string; institution?: string; mask?: string }),
      currency: (r.currency as string | null) ?? null,
      balance: r.balance == null ? null : Number(r.balance),
      on: r.balance_on ? String(r.balance_on).slice(0, 10) : null,
    })),
    unreadable: null,
  };
}

/**
 * Just the statements, for the screen to poll while one is being read — the
 * whole home is a few dozen queries, and this runs every few seconds.
 * Throws on a failed read: a poller that took "no rows" for "nothing reading"
 * would stop watching one still going.
 */
export async function loadImports(profileId: string): Promise<MoneyImport[]> {
  const { data, error } = await copilotDb().from('copilot_money_imports').select(IMPORT_COLS)
    .eq('profile_id', profileId).order('started_at', { ascending: false }).limit(12);
  if (error) throw new Error(describeDbError(error, 'Could not check on your statements.'));
  const now = new Date();
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => importView(r, now));
}

/* ─── A statement in ──────────────────────────────────────────────────────── */

/**
 * The row an import reports on. `link` is the seam for a bank link: its sync
 * starts one of these with source, format and method 'link', and hands the
 * rows its provider returned to finishImport — the same dedupe, the same
 * check, the same read. No link provider exists yet, so nothing on screen
 * offers one (invariant 7); the table already has room for its accounts.
 */
export async function startImport(profileId: string, meta: { fileName: string; format: StatementFormat | 'link'; method: 'parsed' | 'read' | 'link'; source?: 'upload' | 'link' }): Promise<MoneyImport> {
  const { data, error } = await copilotDb().from('copilot_money_imports').insert({
    profile_id: profileId, source: meta.source ?? 'upload', file_name: meta.fileName.slice(0, 160), format: meta.format, method: meta.method, status: 'reading',
  }).select(IMPORT_COLS).single();
  if (error) {
    if (isMissingTable(error)) throw new Error('Statements are not set up on this server yet: apply supabase/migrations/20260929_copilot_money.sql.');
    throw new Error(describeDbError(error, 'Could not start reading that statement.'));
  }
  return importView(data as Record<string, unknown>, new Date());
}

/** Why it could not be read, on the row the sheet reads. Never throws: the failure is already the news. */
export async function failImport(importId: string, reason: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_money_imports')
    .update({ status: 'failed', error: reason.slice(0, 600), finished_at: new Date().toISOString() }).eq('id', importId);
  // The row stays "reading" and reads as stopped after IMPORT_STALE_MS. Late, never "fine".
  if (error) console.error(`[copilot/money] could not mark import ${importId} failed; it will read as stopped:`, error.message);
}

interface Pending {
  accountId: string;
  currency: string | null;
  closing: number | null;
  rows: StatementRow[];
  fingerprints: string[];
}

/**
 * A statement, read, into the ledger — or into `review`, when it could not
 * vouch for itself. Returns the import as the sheet will show it.
 *
 *   parsed or link + anything but unbalanced   in, now: the bank wrote those rows
 *   read + balanced                            in, now: the arithmetic vouched for it
 *   everything else                            review: the person sees the totals first
 *
 * `provider` names where the rows came from — 'upload', or a bank link's
 * aggregator — and keys the account with it, so one bank uploaded and later
 * linked are two accounts until the person says otherwise.
 */
export async function finishImport(
  profileId: string,
  importId: string,
  input: { statement: Statement; dropped: number; truncated?: number; skipped?: string | null; method: 'parsed' | 'read' | 'link'; provider?: string },
): Promise<MoneyImport> {
  const db = copilotDb();
  const st = input.statement;
  if (!st.rows.length) {
    await failImport(importId, input.method === 'read'
      ? 'No transactions could be read from it. If it is a statement, try the CSV or OFX from your bank’s website.'
      : 'No transactions came out of that file.');
    return reloadImport(profileId, importId);
  }
  const checked = checkBalances(st);
  const ready = input.method === 'read' ? checked.check === 'balanced' : checked.check !== 'unbalanced';
  const rows = checked.rows;
  const provider = input.provider ?? 'upload';

  const account = await upsertAccount(profileId, provider, st);
  const fingerprints = rowFingerprints(accountKey(provider, st.account), rows);
  const totalIn = rows.filter((r) => r.amount > 0).reduce((a, r) => a + cents(r.amount), 0) / 100;
  const totalOut = rows.filter((r) => r.amount < 0).reduce((a, r) => a - cents(r.amount), 0) / 100;
  const periodStart = rows.reduce((a, r) => (r.on < a ? r.on : a), rows[0].on);
  const periodEnd = rows.reduce((a, r) => (r.on > a ? r.on : a), rows[0].on);
  const dropped = input.dropped + (input.truncated ?? 0);

  const base = {
    account_id: account.id,
    balance_check: checked.check as BalanceCheck,
    check_detail: checked.detail,
    currency: account.currency,
    period_start: periodStart,
    period_end: periodEnd,
    opening_balance: checked.opening,
    closing_balance: checked.closing,
    rows_found: rows.length,
    rows_dropped: dropped,
    skipped: input.skipped ?? null,
    total_in: totalIn,
    total_out: totalOut,
    finished_at: new Date().toISOString(),
  };

  if (!ready) {
    const pending: Pending = { accountId: account.id, currency: account.currency, closing: checked.closing, rows, fingerprints };
    const { error } = await db.from('copilot_money_imports').update({ ...base, status: 'review', pending }).eq('id', importId);
    if (error) throw new Error(describeDbError(error, 'Could not save what was read.'));
    await logEvent(profileId, 'statement_review', { import_id: importId, rows: rows.length, check: checked.check });
    return reloadImport(profileId, importId);
  }

  const rowsNew = await commitRows(profileId, importId, { accountId: account.id, currency: account.currency, closing: checked.closing, rows, fingerprints });
  const { error } = await db.from('copilot_money_imports').update({ ...base, status: 'ready', rows_new: rowsNew, pending: null }).eq('id', importId);
  if (error) throw new Error(describeDbError(error, 'The rows are in, but the statement could not be marked read.'));
  await afterRowsLanded(profileId, importId, 'system');
  await logEvent(profileId, 'statement_imported', { import_id: importId, rows: rows.length, new: rowsNew, check: checked.check, method: input.method });
  return reloadImport(profileId, importId);
}

async function reloadImport(profileId: string, importId: string): Promise<MoneyImport> {
  const { data } = await copilotDb().from('copilot_money_imports').select(IMPORT_COLS).eq('profile_id', profileId).eq('id', importId).maybeSingle();
  return importView((data ?? { id: importId, status: 'failed', error: 'The statement row could not be read back.' }) as Record<string, unknown>, new Date());
}

/**
 * The account a statement is from, and the currency its rows are in. A file
 * that names none takes the one its account already has: the person said it
 * once (setImportCurrency), and next month's export of the same app is the
 * same money. Writing the file's null over it made them answer every month.
 */
async function upsertAccount(profileId: string, provider: string, st: Statement): Promise<{ id: string; currency: string | null }> {
  const db = copilotDb();
  const externalKey = accountKey(provider, st.account);
  const { data: known, error: readError } = await db.from('copilot_money_accounts').select('currency')
    .eq('profile_id', profileId).eq('provider', provider).eq('external_key', externalKey).maybeSingle();
  if (readError) throw new Error(describeDbError(readError, 'Could not read the account this statement is from.'));
  const currency = st.currency ?? ((known?.currency as string | null) || null);
  const { data, error } = await db.from('copilot_money_accounts').upsert({
    profile_id: profileId,
    provider,
    external_key: externalKey,
    institution: st.account.institution,
    mask: st.account.mask,
    currency,
  }, { onConflict: 'profile_id,provider,external_key' }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not save the account this statement is from.'));
  return { id: String(data.id), currency };
}

/**
 * The rows into copilot_transactions, a page at a time. A row already there —
 * the same fingerprint from an overlapping statement — is skipped by the
 * database, not by a read beforehand, so two uploads racing cannot double it.
 * Returns how many were new.
 */
async function commitRows(profileId: string, importId: string, p: Pending): Promise<number> {
  const db = copilotDb();
  const payload = p.rows.map((r, i) => ({
    profile_id: profileId,
    account_id: p.accountId,
    import_id: importId,
    fingerprint: p.fingerprints[i],
    posted_on: r.on,
    amount: cents(r.amount) / 100,
    currency: p.currency,
    description: r.description.slice(0, 300),
    counterparty_key: rowKey(r),
    balance_after: r.balance == null ? null : cents(r.balance) / 100,
    ...(r.category ? { category: r.category } : {}),
  }));
  let inserted = 0;
  // `category` is 20261001's. Where that is not applied yet the rows go in
  // without it rather than not at all: a statement must never fail on a column
  // only the Money tab reads.
  let withCategory = payload.some((r) => 'category' in r);
  for (let i = 0; i < payload.length; i += 500) {
    const page = payload.slice(i, i + 500);
    let res = await db.from('copilot_transactions')
      .upsert(withCategory ? page : page.map(({ category: _c, ...r }) => r), { onConflict: 'profile_id,fingerprint', ignoreDuplicates: true })
      .select('id');
    if (res.error && withCategory && isMissingColumn(res.error)) {
      withCategory = false;
      res = await db.from('copilot_transactions')
        .upsert(page.map(({ category: _c, ...r }) => r), { onConflict: 'profile_id,fingerprint', ignoreDuplicates: true })
        .select('id');
    }
    if (res.error) throw new Error(describeDbError(res.error, 'Could not save the transactions.'));
    inserted += (res.data ?? []).length;
  }
  // Rows already on file from an earlier upload of the same export get the
  // category they were missing — so re-sharing a budget export fills in the
  // Money tab's history instead of skipping every row it has seen.
  if (withCategory) {
    const byCategory = new Map<string, string[]>();
    payload.forEach((r) => { if (r.category) byCategory.set(r.category, [...(byCategory.get(r.category) ?? []), r.fingerprint]); });
    let failed: string | null = null;
    for (const [category, prints] of byCategory) {
      for (let i = 0; i < prints.length && !failed; i += 200) {
        const { error } = await db.from('copilot_transactions').update({ category }).eq('profile_id', profileId).in('fingerprint', prints.slice(i, i + 200)).is('category', null);
        if (error) failed = describeDbError(error);
      }
    }
    // The rows are in; only the Money tab's categories on older ones are not. Said on the statement's row.
    if (failed) {
      const { error } = await db.from('copilot_money_imports').update({ note: `Categories were not added to rows already on file: ${failed}`.slice(0, 600) }).eq('id', importId);
      if (error) console.error('[copilot/money] could not note a failed category backfill:', failed, error.message);
    }
  }
  // Everybody on the statement gets a row to be named on, once.
  const keys = [...new Set(payload.map((r) => r.counterparty_key))];
  for (let i = 0; i < keys.length; i += 500) {
    const { error } = await db.from('copilot_counterparties')
      .upsert(keys.slice(i, i + 500).map((key) => ({ profile_id: profileId, key, name: displayName(key) })), { onConflict: 'profile_id,key', ignoreDuplicates: true });
    if (error) throw new Error(describeDbError(error, 'Could not save who the statement names.'));
  }
  return inserted;
}

/**
 * Each account's balance: the latest one the rows carry, or a statement's
 * closing figure when that is later. Recomputed rather than updated in place,
 * so removing a statement takes its balance with it.
 */
async function recomputeBalances(profileId: string): Promise<void> {
  const db = copilotDb();
  const { data: accounts } = await db.from('copilot_money_accounts').select('id').eq('profile_id', profileId);
  for (const a of (accounts ?? []) as Array<{ id: string }>) {
    const [tx, imp] = await Promise.all([
      db.from('copilot_transactions').select('posted_on, balance_after').eq('profile_id', profileId).eq('account_id', a.id)
        .not('balance_after', 'is', null).order('posted_on', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      db.from('copilot_money_imports').select('period_end, closing_balance').eq('profile_id', profileId).eq('account_id', a.id)
        .eq('status', 'ready').not('closing_balance', 'is', null).order('period_end', { ascending: false }).limit(1).maybeSingle(),
    ]);
    const fromRow = tx.data ? { on: String(tx.data.posted_on).slice(0, 10), balance: Number(tx.data.balance_after) } : null;
    const fromImport = imp.data ? { on: String(imp.data.period_end).slice(0, 10), balance: Number(imp.data.closing_balance) } : null;
    // On the same day the statement's closing wins: rows written in one batch
    // share created_at, so "the last row" of a day with two is a coin toss —
    // Wise's quarter ends on two rows dated 30 Jun, and the toss read €5 for a
    // closing balance of €0.00. The closing is the end of the checked chain.
    const best = fromRow && fromImport ? (fromImport.on >= fromRow.on ? fromImport : fromRow) : fromRow ?? fromImport;
    await db.from('copilot_money_accounts').update({ balance: best?.balance ?? null, balance_on: best?.on ?? null }).eq('id', a.id);
  }
}

/**
 * What changes when rows land, change or go: the finance row every other part
 * of the app reads, and the wins a client's deposits become. A failure here is
 * written on the statement's own row as its note — the rows are in, and the
 * sheet says what did not follow them.
 */
async function afterRowsLanded(profileId: string, importId: string | null, source: 'manual' | 'system'): Promise<void> {
  const problems: string[] = [];
  // Here, after the import is marked ready, not as the rows go in: the
  // statement's own closing balance only counts once it is ready, and a first
  // Wise upload read €5 — its second-to-last row — for a closing of €0.00.
  try { await recomputeBalances(profileId); } catch (e) { problems.push(`Balances were not updated: ${e instanceof Error ? e.message : String(e)}`); }
  try { await refreshFinance(profileId); } catch (e) { problems.push(`Runway was not updated: ${e instanceof Error ? e.message : String(e)}`); }
  const wins = await recordClientWins(profileId, { source });
  if (wins.error) problems.push(wins.error);
  if (problems.length && importId) {
    const { error } = await copilotDb().from('copilot_money_imports').update({ note: problems.join(' ').slice(0, 600) }).eq('id', importId);
    if (error) console.error('[copilot/money] could not note what failed after an import:', problems, error.message);
  }
  if (problems.length && !importId) throw new Error(problems.join(' '));
}

/* ─── The money book's balance ────────────────────────────────────────────── */

/**
 * The rows that move the book's balance (book.ts bookBalance): logged — no
 * import — and written after the balance was said or dated after its day. A
 * query of its own rather than the read's rows, which stop TX_READ_DAYS back:
 * a book kept longer than that would drift from the Money tab's figure, the
 * one the person checks against their wallet.
 */
export async function bookRowsSince(profileId: string, anchor: BookAnchor): Promise<Array<Pick<LedgerTx, 'on' | 'amount' | 'currency' | 'createdAt' | 'book'>>> {
  const db = copilotDb();
  const out: Array<Pick<LedgerTx, 'on' | 'amount' | 'currency' | 'createdAt' | 'book'>> = [];
  for (let from = 0; from < 20 * PAGE; from += PAGE) {
    const { data, error } = await db.from('copilot_transactions').select('posted_on, amount, currency, created_at, fingerprint')
      .eq('profile_id', profileId).is('import_id', null)
      .or(`created_at.gt."${anchor.at}",posted_on.gt.${anchor.on}`)
      .order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw new Error(describeDbError(error, 'Could not read your money book.'));
    for (const r of (data ?? []) as Array<Record<string, unknown>>) {
      out.push({
        on: String(r.posted_on).slice(0, 10), amount: Number(r.amount), currency: (r.currency as string | null) ?? null,
        createdAt: String(r.created_at ?? ''), book: /^(book|repeat):/.test(String(r.fingerprint ?? '')),
      });
    }
    if ((data ?? []).length < PAGE) return out;
  }
  // Twenty thousand moves since the balance was said, and more beyond: a sum
  // of the first twenty thousand would be a wrong balance that looks right.
  throw new Error('Your money book has more moves since its balance than it can add up at once. Say your balance again on the Money tab to start a fresh count.');
}

/**
 * The repeat rule of each pending row that has one, by row id: what carries a
 * rent past the one row written ahead (lasts.ts). Read on its own because the
 * column is 20261001's — asked for with the rows, a server without it would
 * lose every statement. Throws on any other failure: bills left out without a
 * word make the money look longer than it is.
 */
export async function pendingRepeats(profileId: string, today: string): Promise<Record<string, string>> {
  const { data, error } = await copilotDb().from('copilot_transactions').select('id, repeat')
    .eq('profile_id', profileId).gt('posted_on', today).not('repeat', 'is', null).limit(PAGE);
  if (error && (isMissingColumn(error) || isMissingTable(error))) return {};
  if (error) throw new Error(describeDbError(error, 'Could not read your repeats.'));
  return Object.fromEntries(((data ?? []) as Array<{ id: string; repeat: string }>).map((r) => [String(r.id), r.repeat]));
}

/** The book's balance now, or null when there is no book. Throws when its rows cannot be read: a guess here is a runway. */
export async function bookBalanceNow(profileId: string, finance: Finance | null | undefined, today: string): Promise<number | null> {
  const anchor = anchorOf(finance);
  return anchor ? bookBalance(anchor, await bookRowsSince(profileId, anchor), today) : null;
}

/**
 * A settled finance row written back — unless the book's balance was said
 * again between the read and this write. A settle reads the whole row, works
 * for a second, and writes the whole row: without the guard, a balance typed in
 * that second was overwritten by the one read before it, and the book counted
 * from a number the person had just corrected. Not written, the next settle
 * starts from the new balance; nothing here needs to retry.
 */
export async function writeSettledFinance(profileId: string, prev: Finance, next: Finance): Promise<{ written: boolean; error: string | null }> {
  const base = copilotDb().from('copilot_profiles').update({ finance: next }).eq('id', profileId);
  const guarded = prev.book?.at ? base.eq('finance->book->>at', prev.book.at) : base.is('finance->book', null);
  const { data, error } = await guarded.select('id');
  return { written: !!data?.length, error: error ? describeDbError(error, 'Could not update runway.') : null };
}

/* ─── The finance row ─────────────────────────────────────────────────────── */

/**
 * The money read the way loadHome computes it for the screen, for everything
 * that reads money without drawing it: the plan, the brief. One loader, so the
 * three can never disagree about a figure. Null without statements; throws
 * only on a read that failed, which the caller says rather than drawing blind.
 */
export async function loadMoneyRead(profile: Profile): Promise<MoneyRead | null> {
  const rows = await loadMoneyRows(profile.id);
  if (!rows.ready) return null;
  if (rows.unreadable) throw new Error(rows.unreadable);
  const today = todayIso(profile.timezone);
  const main = mainCurrency(profile.finance, await moneyGoals(profile.id));
  const fx = await ratesFor({ main, rows, finance: profile.finance ?? {}, today });
  return moneyRead({ txs: rows.txs, payees: rows.payees, accounts: rows.accounts, today, currency: main, main, fx: fx.table, fxMissing: fx.missing });
}

/** The goals mainCurrency reads, when the caller has not loaded them. */
export async function moneyGoals(profileId: string): Promise<Array<{ metric: string; unit: string | null; priority: number }>> {
  const { data } = await copilotDb().from('copilot_goals').select('metric, unit, priority').eq('profile_id', profileId).eq('status', 'active');
  return (data ?? []) as Array<{ metric: string; unit: string | null; priority: number }>;
}

/**
 * The rates every figure needs to be in the main currency: each row's day for
 * its currency, each balance's, and the newest for a number typed in another
 * — or for runway itself, the day Settings moves the main currency under it.
 */
export async function ratesFor(input: { main: string; rows: Pick<MoneyRows, 'txs' | 'accounts'>; finance: Finance; today: string }): Promise<LoadedRates> {
  const typed = [
    ...Object.values(input.finance.typed_in ?? {}).map((t) => t?.currency ?? null),
    toCode(input.finance.currency),
    // The book's balance is cash in its own currency from the first load after it is said.
    toCode(input.finance.book?.currency),
  ].filter((c): c is string => !!c && c !== input.main);
  const needs = ratesNeeded({ main: input.main, txs: input.rows.txs, accounts: input.rows.accounts, typed, today: input.today });
  return loadRates(needs, input.today);
}

/**
 * Cash and burn from the rows, into the finance row — where metrics, the
 * forecast, the runway guard, scoreMove and the plan already read them. A
 * number the person typed after the statement's own date is left alone.
 */
export async function refreshFinance(profileId: string): Promise<MoneyRead | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  const rows = await loadMoneyRows(profileId);
  if (rows.unreadable) throw new Error(rows.unreadable);
  const today = todayIso(profile.timezone);
  const prev: Finance = profile.finance ?? {};
  const main = mainCurrency(prev, await moneyGoals(profileId));
  // Rates even without statements: a number typed in pesos in a dollar app needs one.
  const fx = await ratesFor({ main, rows, finance: prev, today });
  const read = rows.ready ? moneyRead({ txs: rows.txs, payees: rows.payees, accounts: rows.accounts, today, currency: main, main, fx: fx.table, fxMissing: fx.missing }) : null;
  const next = financeFromRead(prev, read, new Date().toISOString(), {
    main, latest: (from, to) => latestRate(fx.table, from, to),
    book: await bookBalanceNow(profileId, prev, today),
    statementAt: statementAt(rows.imports),
  });
  if (next === prev) return read;
  const w = await writeSettledFinance(profileId, prev, next);
  if (w.error) throw new Error(w.error);
  return read;
}

/* ─── Deposits into wins ──────────────────────────────────────────────────── */

/**
 * Every recent deposit from a client, as a `won` outcome — or attached to the
 * win already logged by hand for the same money, so nothing counts twice.
 * `source` is 'manual' when the person's naming a payer caused it and 'system'
 * when a new statement brought money from somebody they had already named.
 */
export async function recordClientWins(profileId: string, opts: { keys?: string[]; source: 'manual' | 'system' }): Promise<{ recorded: number; attached: number; error: string | null }> {
  const db = copilotDb();
  const profile = await getProfile(profileId);
  if (!profile) return { recorded: 0, attached: 0, error: null };
  const rows = await loadMoneyRows(profileId);
  if (!rows.ready) return { recorded: 0, attached: 0, error: null };
  if (rows.unreadable) return { recorded: 0, attached: 0, error: `Wins were not recorded: ${rows.unreadable}` };
  const today = todayIso(profile.timezone);
  const due = winsToRecord({ txs: rows.txs, payees: rows.payees, today, keys: opts.keys });
  if (!due.length) return { recorded: 0, attached: 0, error: null };

  const since = new Date(Date.now() - (WIN_RECORD_DAYS + WIN_MATCH_DAYS + 2) * 86_400_000).toISOString();
  const [wins, linked] = await Promise.all([
    db.from('copilot_outcomes').select('id, amount, occurred_at').eq('profile_id', profileId).eq('kind', 'won').gte('occurred_at', since),
    db.from('copilot_transactions').select('outcome_id').eq('profile_id', profileId).not('outcome_id', 'is', null).limit(PAGE),
  ]);
  if (wins.error || linked.error) return { recorded: 0, attached: 0, error: `Wins were not recorded: ${describeDbError(wins.error ?? linked.error)}` };
  const taken = new Set(((linked.data ?? []) as Array<{ outcome_id: string }>).map((x) => x.outcome_id));
  const payee = new Map(rows.payees.map((p) => [p.key, p]));
  // A win credits a goal counted in the main currency: a ₱5,000 deposit
  // recorded as 5,000 would have moved a dollar goal by $5,000.
  const main = mainCurrency(profile.finance, await moneyGoals(profileId));
  const fx = await ratesFor({ main, rows, finance: profile.finance ?? {}, today });

  let recorded = 0;
  let attached = 0;
  const failures: string[] = [];
  for (const tx of due) {
    try {
      const from = toCode(tx.currency);
      if (!from) { failures.push(`a ${tx.on} deposit is in a statement that does not say its currency — say which on Bank statements`); continue; }
      const r = rateOn(fx.table, from, main, tx.on);
      if (!r) { failures.push(`no ${from} to ${main} rate for ${tx.on}${fx.missing[from] ? ` (${fx.missing[from]})` : ''}`); continue; }
      const amount = Math.round(tx.amount * r.rate * 100) / 100;
      const said = from === main ? '' : ` (${moneyText(tx.amount, from)}, ${rateLine(from, main, r, dayLabel)})`;
      let outcomeId = matchWin({ ...tx, amount }, (wins.data ?? []) as Array<{ id: string; amount: number | null; occurred_at: string }>, taken);
      if (outcomeId) attached++;
      else {
        const o = await recordOutcome(profileId, {
          kind: 'won',
          amount,
          currency: financeMark(main),
          note: `From your bank: ${(tx.description ?? payee.get(tx.key)?.name ?? tx.key).slice(0, 160)}${said}`,
          opportunity_id: payee.get(tx.key)?.opportunityId ?? null,
          source: opts.source,
          // Noon on the day it posted: a date, not an instant, and never tomorrow in anybody's timezone.
          occurred_at: `${tx.on}T12:00:00.000Z`,
        });
        outcomeId = o.id;
        recorded++;
      }
      taken.add(outcomeId);
      const { error } = await db.from('copilot_transactions').update({ outcome_id: outcomeId }).eq('profile_id', profileId).eq('id', tx.id);
      if (error) failures.push(describeDbError(error));
    } catch (e) {
      failures.push(e instanceof Error ? e.message : String(e));
    }
  }
  const error = failures.length ? `${failures.length} of ${due.length} deposits could not be recorded as wins: ${failures[0]}` : null;
  return { recorded, attached, error };
}

/* ─── The person's answers ────────────────────────────────────────────────── */

/**
 * Who a payer or payee is. The only way a role is ever set — nothing infers
 * one — and it moves the numbers: "my own account" leaves income and spending,
 * and "a client" turns their recent deposits into wins.
 */
export async function nameCounterparty(profileId: string, key: string, role: PayeeRole | null, opportunityId: string | null): Promise<{ recorded: number; attached: number }> {
  const db = copilotDb();
  const { data: existing, error: readError } = await db.from('copilot_counterparties').select('name').eq('profile_id', profileId).eq('key', key).maybeSingle();
  if (readError) throw new Error(describeDbError(readError, 'Could not read that payer.'));
  if (!existing) throw new MoneyRefusal('That payer is not on any of your statements.');
  // The business comes from the request, and a win recorded against it closes it:
  // it has to be one of this person's, or a client of somebody else's could be touched.
  if (role === 'client' && opportunityId) {
    const { data: opp, error: oppError } = await db.from('copilot_opportunities').select('id').eq('profile_id', profileId).eq('id', opportunityId).maybeSingle();
    if (oppError) throw new Error(describeDbError(oppError, 'Could not check that business.'));
    if (!opp) throw new MoneyRefusal('That business is not one of yours.');
  }
  const { error } = await db.from('copilot_counterparties').update({
    role,
    // A link only means something for a client.
    opportunity_id: role === 'client' ? opportunityId : null,
    named_at: role ? new Date().toISOString() : null,
  }).eq('profile_id', profileId).eq('key', key);
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
  await logEvent(profileId, 'counterparty_named', { role, linked: !!opportunityId });
  await refreshFinance(profileId);
  if (role !== 'client') return { recorded: 0, attached: 0 };
  const wins = await recordClientWins(profileId, { keys: [key], source: 'manual' });
  if (wins.error) throw new Error(wins.error);
  return { recorded: wins.recorded, attached: wins.attached };
}

/** A reading that waited for the person: they looked at the totals and they match. */
export async function confirmImport(profileId: string, importId: string): Promise<void> {
  const db = copilotDb();
  const { data, error } = await db.from('copilot_money_imports').select('status, pending').eq('profile_id', profileId).eq('id', importId).maybeSingle();
  if (error) throw new Error(describeDbError(error, 'Could not read that statement.'));
  if (!data) throw new MoneyRefusal('That statement is not on file any more.');
  if (data.status !== 'review') throw new MoneyRefusal('That statement is not waiting on you.');
  const pending = data.pending as Pending | null;
  if (!pending?.rows?.length) throw new MoneyRefusal('Nothing is waiting on that statement. Upload it again.');
  const rowsNew = await commitRows(profileId, importId, pending);
  const { error: e2 } = await db.from('copilot_money_imports')
    .update({ status: 'ready', rows_new: rowsNew, pending: null, confirmed_at: new Date().toISOString() })
    .eq('profile_id', profileId).eq('id', importId);
  if (e2) throw new Error(describeDbError(e2, 'The rows are in, but the statement could not be marked read.'));
  await logEvent(profileId, 'statement_confirmed', { import_id: importId, new: rowsNew });
  await afterRowsLanded(profileId, importId, 'system');
}

/**
 * The currency of a file that did not say — a budgeting app's export, most
 * often. Set on its whole account, not just this upload: last month's export
 * of the same app shares the account and is in the same money. Until this is
 * said, its rows sit outside any statement that names a currency (moneyRead).
 */
export async function setImportCurrency(profileId: string, importId: string, raw: string): Promise<void> {
  const currency = raw.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new MoneyRefusal('A currency is three letters: PHP, EUR, USD.');
  const db = copilotDb();
  const { data, error } = await db.from('copilot_money_imports').select('account_id, currency, pending').eq('profile_id', profileId).eq('id', importId).maybeSingle();
  if (error) throw new Error(describeDbError(error, 'Could not read that statement.'));
  if (!data) throw new MoneyRefusal('That statement is not on file any more.');
  if (data.currency) throw new MoneyRefusal(`That statement says it is in ${data.currency}.`);
  const pending = data.pending as Pending | null;
  const accountId = (data.account_id as string | null) ?? null;
  const writes = [
    db.from('copilot_money_imports').update({ currency, ...(pending ? { pending: { ...pending, currency } } : {}) }).eq('profile_id', profileId).eq('id', importId),
  ];
  if (accountId) {
    writes.push(
      db.from('copilot_money_imports').update({ currency }).eq('profile_id', profileId).eq('account_id', accountId).is('currency', null),
      db.from('copilot_money_accounts').update({ currency }).eq('profile_id', profileId).eq('id', accountId),
      db.from('copilot_transactions').update({ currency }).eq('profile_id', profileId).eq('account_id', accountId).is('currency', null),
    );
  }
  for (const w of writes) {
    const { error: e } = await w;
    if (e) throw new Error(describeDbError(e, 'Could not save the currency.'));
  }
  await logEvent(profileId, 'statement_currency', { import_id: importId, currency });
  await refreshFinance(profileId);
}

/**
 * A statement removed, and the rows it brought in with it — and its account,
 * when nothing else is left on it, so an empty account does not linger as one
 * "with no balance". Wins its deposits became stay: they are the person's
 * record of work, and the sheet says so before they tap.
 */
export async function discardImport(profileId: string, importId: string): Promise<void> {
  const db = copilotDb();
  const { error } = await db.from('copilot_money_imports').delete().eq('profile_id', profileId).eq('id', importId);
  if (error) throw new Error(describeDbError(error, 'Could not remove that statement.'));
  const { data: accounts } = await db.from('copilot_money_accounts').select('id').eq('profile_id', profileId);
  for (const a of (accounts ?? []) as Array<{ id: string }>) {
    const [tx, imp] = await Promise.all([
      db.from('copilot_transactions').select('id', { count: 'exact', head: true }).eq('profile_id', profileId).eq('account_id', a.id),
      db.from('copilot_money_imports').select('id', { count: 'exact', head: true }).eq('profile_id', profileId).eq('account_id', a.id),
    ]);
    if (!tx.error && !imp.error && !tx.count && !imp.count) await db.from('copilot_money_accounts').delete().eq('id', a.id);
  }
  await recomputeBalances(profileId);
  await refreshFinance(profileId);
}

/**
 * Every row this app read off somebody's bank, gone: transactions, statements,
 * payers, accounts — and the cash and burn that came from them. Wins already
 * recorded stay: they are the person's record of work, not bank data.
 */
export async function forgetMoney(profileId: string): Promise<void> {
  const db = copilotDb();
  // What was read off a bank, not what the person logged on the Money tab:
  // the button says "read off your bank", and a cash book is theirs, kept to the
  // peso. Its rows carry no import, and its account is provider 'book'.
  const steps = [
    () => db.from('copilot_transactions').delete().eq('profile_id', profileId).not('import_id', 'is', null),
    () => db.from('copilot_money_imports').delete().eq('profile_id', profileId),
    () => db.from('copilot_counterparties').delete().eq('profile_id', profileId),
    () => db.from('copilot_money_accounts').delete().eq('profile_id', profileId).neq('provider', 'book'),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error && !isMissingTable(error)) throw new Error(describeDbError(error, 'Could not delete your statement data.'));
  }
  const profile = await getProfile(profileId);
  if (profile) {
    const next = financeWithoutStatements(profile.finance ?? {}, new Date().toISOString());
    const { error } = await db.from('copilot_profiles').update({ finance: next }).eq('id', profileId);
    if (error) throw new Error(describeDbError(error, 'Your statement rows are gone, but runway still shows their numbers.'));
  }
  await logEvent(profileId, 'statements_forgotten', {});
}
