'use client';
// Debts on the Money tab: what you owe and what is owed to you, one tap from
// the balance they decide. They were a sheet behind You, where nobody who was about
// to spend the money would look.
//
// A payment here is a move in the book (bookstore.ts payOwed): the balance, the
// list and what is left change together. Nothing here sends money anywhere, and
// the sheet says so.
import { useRef, useState } from 'react';
import type { BookPayload } from '@/lib/copilot/money/bookstore';
import { bookDayLabel, bookMoney, cleanAmount } from '@/lib/copilot/money/book';
import { currencyMark } from '@/lib/copilot/money/fx';
import { addDay } from '@/lib/copilot/money/ledger';
import type { OwedLine } from '@/lib/copilot/money/owed';
import { newMoveId } from './bookLocal';
import { IconMic } from './icons2';
import type { Book } from './MoneyTab';

function dueWords(l: OwedLine, today: string): string {
  if (!l.due) return 'No due date';
  if (l.late > 0) return `${l.late} day${l.late === 1 ? '' : 's'} overdue`;
  return `Due ${bookDayLabel(l.due, today).replace(/^To/, 'to')}`;
}

/** Every debt, late ones first. Its own view beside List and Calendar: a debt is not looked at each time the money is. */
export function OwedView({ b, book }: { b: BookPayload; book: Book }) {
  const o = b.owed;
  const add = () => book.openEntry({ kind: 'owe' });
  const m = (n: number) => bookMoney(n, b.view);
  if (!o.lines.length) {
    return <button className="cp-card cp2-owed-none" onClick={add}><span>Money you owe, or are owed</span><b>Add</b></button>;
  }
  const unrated = o.lines.filter((l) => l.shown == null).length;
  return (
    <section className="cp2-owed" aria-label="Money owed">
      <div className="cp2-owed-sum">
        <p className="cp2-bk-totals">
          {[o.out > 0 ? <span key="o">You owe <b>{m(o.out)}</b></span> : null, o.in > 0 ? <span key="i">Owed to you <b>{m(o.in)}</b></span> : null].filter(Boolean).map((x, i) => <span key={i}>{i > 0 ? ' · ' : ''}{x}</span>)}
          {unrated > 0 && <span> · {unrated} with no rate to {b.view} left out</span>}
        </p>
        <button className="cp2-bank-inline" onClick={add}>Add</button>
      </div>
      <div className="cp-list cp2-bk-lines">
        {o.lines.map((l) => (
          <button key={l.id} className="cp2-bk-line" onClick={() => book.openEntry({ kind: 'pay', debt: l })}>
            <span className="main">
              <span className="t">{l.name}</span>
              <span className={`s${l.late > 0 ? ' late' : ''}`}>
                {[dueWords(l, b.today), l.paid > 0 ? `${bookMoney(l.paid, l.currency)} of ${bookMoney(l.total, l.currency)} paid` : null].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="amt">
              <b className={l.direction === 'in' ? 'in' : ''}>{l.shown != null ? m(l.shown) : bookMoney(l.left, l.currency)}</b>
              <span className="s">{l.direction === 'in' ? 'owed to you' : 'you owe'}{l.shown != null && l.currency !== b.view ? ` · ${bookMoney(l.left, l.currency)}` : ''}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** A payment on one debt, whole or part. Opens on all that is left: the usual payment is the rest of it. */
export function PayForm({ b, book, debt }: { b: BookPayload; book: Book; debt: OwedLine }) {
  const out = debt.direction === 'out';
  const [amount, setAmount] = useState(String(debt.left));
  const [on, setOn] = useState(b.today);
  // One id for as long as the sheet is open: a tap again after a lost answer is the same payment.
  const id = useRef(newMoveId());
  const yesterday = addDay(b.today, -1);
  const n = Number(amount || '0');
  const rest = Math.round((debt.left - n) * 100) / 100;
  const m = (x: number) => bookMoney(x, debt.currency);
  const save = async () => {
    const ok = await book.write({ action: 'pay', id: debt.id, new: id.current, amount, on }, rest > 0 ? `Logged. ${m(rest)} left.` : out ? 'Logged. That debt is paid off.' : 'Logged. That is all of it.');
    if (ok) book.closeEntry();
  };
  return (
    <div className="cp2-pad">
      <h3>{out ? `You paid ${debt.name}` : `${debt.name} paid you`}</h3>
      <p className="desc">{out ? 'This records a payment you made; it does not send money. It comes off your balance and off the debt.' : 'This records money you received. It goes into your balance and comes off what they owe.'}</p>
      {debt.note && <p className="cp-help">{debt.note}</p>}
      <div className="cp2-pad-amount">
        <span className="cp2-pad-cur" aria-hidden>{currencyMark(debt.currency)}</span>
        <input className="cp2-pad-num" inputMode="decimal" enterKeyHint="done" autoComplete="off" value={amount} placeholder="0"
          aria-label={`Amount in ${debt.currency}`} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setAmount(cleanAmount(e.target.value))} />
      </div>
      <p className={`cp-label cp2-pad-label${rest < 0 ? ' cp2-pad-over' : ''}`}>
        {rest > 0 ? `${m(rest)} left after this` : rest < 0 ? `${m(-rest)} more than is left: check the amount` : 'All of it'}
      </p>
      <div className="cp-chips cp2-pad-chips" role="group" aria-label="Day it was paid">
        <button className={`cp-fchip cp2-pad-chip${on === b.today ? ' active' : ''}`} aria-pressed={on === b.today} onClick={() => setOn(b.today)}>Today</button>
        <button className={`cp-fchip cp2-pad-chip${on === yesterday ? ' active' : ''}`} aria-pressed={on === yesterday} onClick={() => setOn(yesterday)}>Yesterday</button>
        <input type="date" max={b.today} className={`cp-fchip cp2-pad-date${on !== b.today && on !== yesterday ? ' active' : ''}`} value={on} onChange={(e) => e.target.value && setOn(e.target.value)} aria-label="Another day" />
      </div>
      <button className="cp-btn primary block cp2-pad-go" disabled={book.busy || !(n > 0)} onClick={() => void save()}>{book.busy ? 'Saving…' : 'Log payment'}</button>
      <button className="cp-btn block" disabled={book.busy} onClick={() => book.openEntry({ kind: 'owe', debt })}>Edit this debt</button>
    </div>
  );
}

/** A new debt started for the person: said to the mic ("Marco owes me 1200"), or asked for the right way round by Today. */
export interface DebtStart { direction: 'in' | 'out'; name?: string; amount?: string; currency?: string | null; heard?: string }

/** A debt written down or corrected. */
export function DebtForm({ b, book, debt, start }: { b: BookPayload; book: Book; debt?: OwedLine; start?: DebtStart }) {
  const [direction, setDirection] = useState<'in' | 'out'>(debt?.direction ?? start?.direction ?? 'out');
  const [name, setName] = useState(debt?.name ?? start?.name ?? '');
  const [amount, setAmount] = useState(debt ? String(debt.total) : start?.amount ?? '');
  const [currency, setCurrency] = useState(debt?.currency ?? start?.currency ?? b.currency);
  const [due, setDue] = useState(debt?.due ?? '');
  const [note, setNote] = useState(debt?.note ?? '');
  const [sure, setSure] = useState(false);
  const id = useRef(newMoveId());
  // Once some of it is paid, the payments are in its currency and go its way.
  const fixed = !!debt && debt.paid > 0;
  const save = async () => {
    const ok = await book.write({ action: 'owe', ...(debt ? { id: debt.id } : { new: id.current }), direction, name, amount, currency, due_on: due || null, note }, debt ? 'Saved.' : 'Added.');
    if (ok) book.closeEntry();
  };
  const close = async (how: 'settled' | 'remove') => {
    const ok = await book.write({ action: 'close', id: debt!.id, how }, how === 'remove' ? 'Deleted. Payments you logged stay in your list.' : 'Closed. Your balance did not change.');
    if (ok) book.closeEntry();
  };
  return (
    <div className="cp2-pad">
      <h3>{debt ? 'Edit this debt' : start?.direction === 'in' ? 'Who owes you?' : 'Add a debt'}</h3>
      {/* The words as heard: a name the mic got wrong is caught here, before it is kept. */}
      {!debt && start?.heard && <div className="cp2-pad-heard"><IconMic /><div><q>{start.heard}</q></div></div>}
      {!debt && <p className="desc">Adding it does not change your balance. If you just borrowed or lent the cash, log that with + too.</p>}
      <div className="cp2-bk-seg wide" role="group" aria-label="Which way">
        <button className={direction === 'out' ? 'on' : ''} aria-pressed={direction === 'out'} disabled={fixed} onClick={() => setDirection('out')}>I owe it</button>
        <button className={direction === 'in' ? 'on' : ''} aria-pressed={direction === 'in'} disabled={fixed} onClick={() => setDirection('in')}>Owed to me</button>
      </div>
      <input className="cp-input cp2-pad-field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={direction === 'out' ? 'Who you owe' : 'Who owes you'} aria-label="Who it is with" />
      <div className="cp-input-row cp2-bk-balrow">
        <input className="cp-input cp2-bk-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(cleanAmount(e.target.value))} placeholder="0" aria-label="The whole amount" />
        <select className="cp-input cp2-mny-cur" value={currency} disabled={fixed} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency">
          {[...new Set([currency, b.currency, b.main, 'PHP', 'USD', 'EUR', 'GBP'])].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {fixed && <p className="cp-help">The whole amount, before the {bookMoney(debt.paid, debt.currency)} already paid.</p>}
      <div className="cp-label cp2-pad-label">Due</div>
      <div className="cp-chips cp2-pad-chips">
        <button className={`cp-fchip cp2-pad-chip${!due ? ' active' : ''}`} aria-pressed={!due} onClick={() => setDue('')}>No date</button>
        <input type="date" className={`cp-fchip cp2-pad-date${due ? ' active' : ''}`} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      </div>
      {!due && direction === 'out' && <p className="cp-help">With no date it is listed, but not counted in how long your money lasts or what is safe to spend.</p>}
      {direction === 'in' && <p className="cp-help">Not counted as money you have until it is paid.</p>}
      <input className="cp-input cp2-pad-field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" />
      <button className="cp-btn primary block cp2-pad-go" disabled={book.busy || !name.trim() || !(Number(amount) > 0)} onClick={() => void save()}>{book.busy ? 'Saving…' : debt ? 'Save' : 'Add it'}</button>
      {debt && <button className="cp-btn block" disabled={book.busy} onClick={() => void close('settled')}>Close it without a payment</button>}
      {debt && <button className="cp-btn block cp2-pad-del" disabled={book.busy} onClick={() => { if (sure) void close('remove'); else setSure(true); }}>{sure ? 'Tap again to delete' : 'Delete'}</button>}
    </div>
  );
}
