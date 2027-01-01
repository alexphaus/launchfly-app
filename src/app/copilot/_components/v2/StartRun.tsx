'use client';
// The first run at /copilot2: a name, then three questions, one a screen — what
// do you have, what is due next, who owes you — and then the first card.
//
// Each answer is a number the person knows without looking, and together they
// are the sum the app exists to do, so the last screen already says it: short by
// how much, or covered. The bill and the debt can be skipped; the balance
// cannot, since there is nothing to say without it. What was typed is checked as
// it is sent (money/start.ts), and anything that did not save is said before the
// app opens (moneystart.ts).
//
// The older first run (Onboarding.tsx) asks for an offer and a goal and is kept
// for /copilot and /lifeos. What it asked is still asked here, later, by the
// screens that need it.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { bookMoney } from '@/lib/copilot/money/book';
import { billWord, coverMoney, onDay } from '@/lib/copilot/money/cover';
import { currencyForZone } from '@/lib/copilot/money/ledger';
import { billEntry } from '@/lib/copilot/money/start';
import { post } from '../api';
import { useShell } from '../shell';
import { AmountField, BillFields, OwesFields, emptyBill, emptyOwes } from './StartFields';

const CURRENCIES = ['PHP', 'USD', 'EUR', 'GBP', 'SGD', 'AUD'];
const ALL = 3;

export default function StartRun() {
  const router = useRouter();
  const shell = useShell();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [balance, setBalance] = useState('');
  const [bill, setBill] = useState(emptyBill);
  const [owes, setOwes] = useState(emptyOwes);
  const [skipped, setSkipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missed, setMissed] = useState<string[] | null>(null);
  // Known only on the phone: its own zone, what that zone spends in, and the day it is there.
  const [here, setHere] = useState({ timezone: 'UTC', currency: 'PHP', today: '' });
  // A share made while signed out lands here: said, because this is the only screen the person sees.
  const [arrived, setArrived] = useState<string | null>(null);
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setHere({ timezone, currency: currencyForZone(timezone) ?? 'PHP', today: new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) });
    const q = new URLSearchParams(window.location.search);
    // A sign-in link for an email with no account yet lands here with it.
    const e = q.get('email');
    if (e) setEmail(e);
    const shared = q.get('shared');
    if (shared === 'text') setArrived('Sign in first. What you shared waits on this phone for half an hour.');
    else if (shared && shared !== 'text') setArrived(q.get('why') || 'Sign in or set up first, then share it again.');
  }, []);
  // Each screen starts at its top, and says so to a screen reader.
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (step) head.current?.focus({ preventScroll: true }); setError(null); }, [step]);

  const cur = here.currency;
  const have = Number(balance);
  const owed = !skipped && Number(bill.amount) > 0 && bill.on ? Number(bill.amount) : 0;
  const gap = Math.round((owed - have) * 100) / 100;

  const toOwes = () => {
    // Checked here as the server will, while the field it is about is still on the screen.
    try { billEntry(bill, here.today); } catch (e) { return setError(e instanceof Error ? e.message : 'That bill is not complete.'); }
    setSkipped(false); setStep(3);
  };
  const finish = async (withOwes: boolean) => {
    setBusy(true); setError(null);
    try {
      const r = await post<{ missed?: string[] }>('/onboard', {
        start: 'money', name, email: email.trim() || undefined, timezone: here.timezone, currency: cur, balance,
        bill: skipped ? null : bill, owed: withOwes ? owes : null,
      });
      if (r.missed?.length) { setMissed(r.missed); setBusy(false); return; }
      router.refresh(); // `busy` stays: the button must not come back while the app loads behind it
    } catch (e) {
      setError(e instanceof TypeError ? 'No connection. What you typed is still here: try again in a moment.' : e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  };

  if (missed) {
    return (
      <div className="cp-frame cp2-frame"><main className="cp2-start">
        <h1>You’re in, but not everything was saved.</h1>
        {missed.map((m) => <p key={m} className="cp2-strip">{m}.</p>)}
        <p>You can add it again inside. Nothing else is wrong.</p>
        <div className="cp2-acts"><button className="cp2-go" onClick={() => router.refresh()}>Open Copilot</button></div>
      </main></div>
    );
  }
  return (
    <div className="cp-frame cp2-frame">
      <main className="cp2-start">
        {step > 0 && <div className="cp2-topline"><button className="cp2-tlink" disabled={busy} onClick={() => setStep(step - 1)}>Back</button><span className="cp2-count">{step} of {ALL}</span></div>}
        {arrived && step === 0 && <p className="cp2-strip" role="status">{arrived}</p>}

        {step === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
            <h1>Never be short on rent again.</h1>
            <p>Copilot adds up what you have and what is due. When it won’t cover the next bill, it says so days before, by how much, and who owes you enough to fix it.</p>
            <p>Three questions, then your first answer.</p>
            <label className="cp2-flabel" htmlFor="cp2-start-name">Your first name</label>
            <input id="cp2-start-name" className="cp2-field" value={name} maxLength={80} autoComplete="given-name" enterKeyHint="go" onChange={(e) => setName(e.target.value)} />
            <div className="cp2-acts">
              <button type="submit" className="cp2-go" disabled={!name.trim()}>Start</button>
              <a className="cp2-quiet" href={`${shell}/login`}>I have an account</a>
            </div>
            <p className="cp2-small">It never connects to your bank, and nothing is sent without you. <a href={`${shell}/privacy`}>Privacy</a> · <a href={`${shell}/terms`}>Terms</a> · <a href={`${shell}/pricing`}>Plans</a></p>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={(e) => { e.preventDefault(); if (balance.trim()) setStep(2); }}>
            <h1 ref={head} tabIndex={-1}>How much do you have right now?</h1>
            <p>Cash, bank and e-wallets, added up. Close is fine: you can correct it any time.</p>
            <AmountField value={balance} onChange={setBalance} currency={cur} label="How much you have now" autoFocus />
            <div className="cp2-chips" role="group" aria-label="Currency">
              {[...new Set([cur, ...CURRENCIES])].slice(0, 6).map((c) => <button type="button" key={c} className={`cp2-chip${c === cur ? ' on' : ''}`} aria-pressed={c === cur} onClick={() => setHere({ ...here, currency: c })}>{c}</button>)}
            </div>
            <div className="cp2-acts"><button type="submit" className="cp2-go" disabled={!balance.trim()}>Next</button></div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={(e) => { e.preventDefault(); toOwes(); }}>
            <h1 ref={head} tabIndex={-1}>What is the next bill you can’t miss?</h1>
            <BillFields v={bill} set={(v) => { setBill(v); setError(null); }} currency={cur} today={here.today} />
            {error && <p className="cp2-bad" role="alert">{error}</p>}
            <div className="cp2-acts">
              <button type="submit" className="cp2-go" disabled={!(Number(bill.amount) > 0) || !bill.on || !bill.name.trim()}>Next</button>
              <button type="button" className="cp2-quiet" onClick={() => { setSkipped(true); setStep(3); }}>Skip this</button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={(e) => { e.preventDefault(); void finish(true); }}>
            {/* The sum, the moment it can be done: the reason to answer the last question is on the same screen. */}
            {owed > 0 && <p className={`cp2-startsum${gap > 0 ? ' short' : ''}`} role="status">{gap > 0 ? `You have ${bookMoney(have, cur)}. That is ${coverMoney(gap, cur, 'up')} short for ${billWord(bill.name)} ${onDay(bill.on, here.today)}.` : `${bookMoney(have, cur)} covers ${billWord(bill.name)} ${onDay(bill.on, here.today)}, with ${coverMoney(-gap, cur)} left.`}</p>}
            <h1 ref={head} tabIndex={-1}>Does anyone owe you money?</h1>
            <p>A client, a friend, anyone still to pay you. One is enough for now.</p>
            <OwesFields v={owes} set={setOwes} currency={cur} />
            {error && <p className="cp2-bad" role="alert">{error}</p>}
            <div className="cp2-acts">
              <button type="submit" className="cp2-go" disabled={busy || !owes.name.trim() || !(Number(owes.amount) > 0)}>{busy ? 'Setting up…' : 'Show me today'}</button>
              <button type="button" className="cp2-quiet" disabled={busy} onClick={() => void finish(false)}>Nobody owes me</button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
