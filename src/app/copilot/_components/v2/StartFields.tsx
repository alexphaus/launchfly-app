'use client';
// The fields for a bill and for somebody who owes you, drawn once and used
// twice: in the first run (StartRun.tsx) and in the sheet Today opens when it
// knows of no bill (BillForm below). lib/copilot/money/start.ts checks both.
import { useRef, useState } from 'react';
import { BILL_KINDS, BILL_NAME_MAX, billEntry, dueChips, type BillInput, type OwesInput } from '@/lib/copilot/money/start';
import { cleanAmount } from '@/lib/copilot/money/book';
import { currencyMark } from '@/lib/copilot/money/fx';
import { addDay } from '@/lib/copilot/money/ledger';
import type { BookPayload } from '@/lib/copilot/money/bookstore';
import { newMoveId } from './bookLocal';
import type { Book } from './MoneyTab';

export const emptyBill = (): BillInput => ({ name: 'Rent', amount: '', on: '', monthly: true });
export const emptyOwes = (): OwesInput => ({ name: '', amount: '', due_on: null });

/** An amount, with its mark beside it: the number keyboard, and only what an amount can hold. */
export function AmountField({ value, onChange, currency, label, autoFocus }: { value: string; onChange: (v: string) => void; currency: string; label: string; autoFocus?: boolean }) {
  return (
    <label className="cp2-amount">
      <span aria-hidden>{currencyMark(currency)}</span>
      <input inputMode="decimal" autoComplete="off" enterKeyHint="done" value={value} placeholder="0" aria-label={label} autoFocus={autoFocus} onChange={(e) => onChange(cleanAmount(e.target.value))} />
    </label>
  );
}

export function BillFields({ v, set, currency, today }: { v: BillInput; set: (v: BillInput) => void; currency: string; today: string }) {
  const [other, setOther] = useState(!BILL_KINDS.some((b) => b.name === v.name) && !!v.name);
  const chips = dueChips(today);
  return (
    <div className="cp2-fields">
      <div className="cp2-chips" role="group" aria-label="What the bill is for">
        {BILL_KINDS.map((b) => (
          <button type="button" key={b.name} className={`cp2-chip${!other && v.name === b.name ? ' on' : ''}`} aria-pressed={!other && v.name === b.name} onClick={() => { setOther(false); set({ ...v, name: b.name }); }}>{b.name}</button>
        ))}
        <button type="button" className={`cp2-chip${other ? ' on' : ''}`} aria-pressed={other} onClick={() => { setOther(true); set({ ...v, name: '' }); }}>Other</button>
      </div>
      {other && <input className="cp2-field" value={v.name} maxLength={BILL_NAME_MAX} placeholder="What is it for?" aria-label="What the bill is for" autoFocus onChange={(e) => set({ ...v, name: e.target.value })} />}
      <AmountField value={String(v.amount)} onChange={(amount) => set({ ...v, amount })} currency={currency} label="How much the bill is" />
      <span className="cp2-flabel" id="cp2-due-l">Next due</span>
      <div className="cp2-chips" role="group" aria-labelledby="cp2-due-l">
        {chips.map((c) => <button type="button" key={c.on} className={`cp2-chip${v.on === c.on ? ' on' : ''}`} aria-pressed={v.on === c.on} onClick={() => set({ ...v, on: c.on })}>{c.label}</button>)}
        <input type="date" className={`cp2-chip cp2-date${v.on && !chips.some((c) => c.on === v.on) ? ' on' : ''}`} min={addDay(today, 1)} max={addDay(today, 366)} value={v.on} aria-label="Another day" onChange={(e) => set({ ...v, on: e.target.value })} />
      </div>
      <label className="cp2-tick"><input type="checkbox" checked={v.monthly} onChange={(e) => set({ ...v, monthly: e.target.checked })} /><span>Every month on that day</span></label>
    </div>
  );
}

export function OwesFields({ v, set, currency }: { v: OwesInput; set: (v: OwesInput) => void; currency: string }) {
  return (
    <div className="cp2-fields">
      <input className="cp2-field" value={v.name} maxLength={120} placeholder="Their name" aria-label="Who owes you" autoComplete="off" onChange={(e) => set({ ...v, name: e.target.value })} />
      <AmountField value={String(v.amount)} onChange={(amount) => set({ ...v, amount })} currency={currency} label="How much they owe you" />
      <span className="cp2-flabel" id="cp2-owed-l">They should pay by</span>
      <div className="cp2-chips" role="group" aria-labelledby="cp2-owed-l">
        <button type="button" className={`cp2-chip${!v.due_on ? ' on' : ''}`} aria-pressed={!v.due_on} onClick={() => set({ ...v, due_on: null })}>No date</button>
        <input type="date" className={`cp2-chip cp2-date${v.due_on ? ' on' : ''}`} value={v.due_on ?? ''} aria-label="The day they should pay" onChange={(e) => set({ ...v, due_on: e.target.value || null })} />
      </div>
    </div>
  );
}

/** The next bill, from Today: written as an upcoming move, which is what every figure about what is due reads. */
export function BillForm({ b, book }: { b: BookPayload; book: Book }) {
  const [v, set] = useState<BillInput>(emptyBill);
  const [error, setError] = useState<string | null>(null);
  // One id for as long as the sheet is open: a tap again after a lost answer is the same bill.
  const id = useRef(newMoveId());
  const save = async () => {
    setError(null);
    let entry;
    try { entry = billEntry(v, b.today); } catch (e) { return setError(e instanceof Error ? e.message : 'That bill is not complete.'); }
    const ok = await book.write({ action: 'add', id: id.current, currency: b.currency, ...entry }, 'Added. Today counts with it from now on.');
    if (ok) book.closeEntry();
  };
  return (
    <div className="cp2-form">
      <h3>Your next bill</h3>
      <p className="desc">The one you would least like to miss. It is listed as upcoming, and your balance does not change until its day.</p>
      <BillFields v={v} set={set} currency={b.currency} today={b.today} />
      {error && <p className="cp2-bad" role="alert">{error}</p>}
      <button className="cp-btn primary block" disabled={book.busy || !(Number(v.amount) > 0) || !v.on || !v.name.trim()} onClick={() => void save()}>{book.busy ? 'Saving…' : 'Add it'}</button>
    </div>
  );
}
