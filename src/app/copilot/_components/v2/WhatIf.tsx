'use client';
// The gap, and the ways out of it tried before any is done (money/whatif.ts has
// the sums). Ticking a choice redraws the days ahead and says what it came to;
// the button then goes through the ticked ones, one at a time.
//
// Nothing ticked is done by ticking it. A message is the person's to send, a
// subscription is theirs to cancel where they pay for it, and a bill changes in
// the book only after they have said it did (invariants 4 and 11).
import { useMemo, useState } from 'react';
import type { BillAsk } from '@/lib/copilot/day';
import { askMessage, billWord, coverMoney, onDay, type Cover } from '@/lib/copilot/money/cover';
import { dayLabel } from '@/lib/copilot/money/ledger';
import {
  BRING, askedOf, bringWords, choiceWords, choicesFor, countsLine, moveMessage, moveTitle, replyBill, replyTitle, usualDay, whatIf, whatIfTitle, type Choice, type WhatIf as Result,
} from '@/lib/copilot/money/whatif';
import type { HomeData } from '@/lib/copilot/types';
import { Ask } from './Ask';
import { newMoveId } from './bookLocal';
import type { Book } from './MoneyTab';
import type { Day } from './useDay';

/* ─── The line ────────────────────────────────────────────────────────────── */

const W = 300;
const H = 60;
/** The balance day by day, in steps, since a bill leaves all at once. Under nothing it changes colour, and the first such day is marked. */
function Days({ w, c }: { w: Result; c: Cover }) {
  const lefts = w.days.map((d) => d.left);
  const top = Math.max(c.balance, ...lefts, 1);
  const low = Math.min(0, ...lefts);
  // A little under the line even when nothing goes there, so that zero is seen to be a floor and not the edge.
  const floor = Math.min(low, -top * 0.18);
  const x = (i: number) => 3 + (i * (W - 6)) / (w.days.length - 1);
  const y = (v: number) => 3 + ((top - v) * (H - 6)) / (top - floor);
  const zero = y(0);
  const at = w.breaks ? w.days.findIndex((d) => d.on === w.breaks!.on) : -1;
  const line = w.days.reduce((a, d, i) => (i ? `${a} H${x(i).toFixed(1)} V${y(d.left).toFixed(1)}` : `M${x(0)} ${y(c.balance).toFixed(1)} V${y(d.left).toFixed(1)}`), '');
  const said = w.breaks ? `It runs out ${onDay(w.breaks.on, c.today)}, ${coverMoney(w.breaks.short, c.currency, 'up')} short.` : 'It does not run out.';
  // The day it runs out is named under its mark, unless that would print over the words at either end.
  const named = at >= 0 && x(at) > W * 0.42 && x(at) < W * 0.74;
  return (
    <div className="cp2-if-days">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`What you have each day until ${dayLabel(w.until)}. ${said}`}>
        <line className="zero" x1="3" x2={W - 3} y1={zero} y2={zero} />
        {/* Each half is clipped by the other: one line, blue above nothing and brown below it. */}
        <svg x="0" y="0" width={W} height={zero} viewBox={`0 0 ${W} ${zero}`}><path className="over" d={line} /></svg>
        {w.breaks && <svg x="0" y={zero} width={W} height={H - zero} viewBox={`0 ${zero} ${W} ${H - zero}`}><path className="under" d={line} /></svg>}
        {at >= 0 && <circle cx={x(at)} cy={zero} r="5" />}
      </svg>
      <div className="ends" aria-hidden="true">
        <span>{coverMoney(c.balance, c.currency)} today</span>
        {named && <span className="mark" style={{ left: `${(x(at) / W) * 100}%` }}>{dayLabel(w.breaks!.on)}</span>}
        <span>{dayLabel(w.until)}</span>
      </div>
    </div>
  );
}

/* ─── The choices ─────────────────────────────────────────────────────────── */

function Row({ on, title, sub, tap }: { on: boolean; title: string; sub: string; tap: () => void }) {
  return (
    <button className="cp2-if-row" aria-pressed={on} onClick={tap}>
      <span className="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <span className="main"><b>{title}</b><span>{sub}</span></span>
    </button>
  );
}

/** What the button does first, in a word or two. */
function goLabel(todo: Choice[]): string {
  if (todo.length > 1) return `Do these ${todo.length}`;
  const x = todo[0];
  if (x.kind === 'debtor') return `Write to ${x.debtor.name.trim().split(/\s+/)[0]}`;
  if (x.kind === 'move') { const who = askedOf(x.bill); return who ? `Write to ${who}` : 'Write the message'; }
  return x.bill.src?.every ? 'Cancel it' : 'Leave it out';
}

export function WhatIfCard({ c, asked, home, book, day, today, say, hold, done, put }: {
  c: Cover;
  /** Somebody written to lately: still a choice, and no longer the one the button offers by itself. */
  asked: { id: string; line: string } | null;
  home: HomeData; book: Book; day: Day; today: string; say: (m: string) => void;
  /** Keep this card up while the ticked ones are gone through: each of them changes the gap it was dealt for. */
  hold: () => void; done: () => void; put: () => void;
}) {
  const choices = useMemo(() => choicesFor(c, day.day.billAsks), [c, day.day.billAsks]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [todo, setTodo] = useState<Choice[]>([]);
  const [at, setAt] = useState(0);
  const [wrote, setWrote] = useState(false);

  const usual = usualDay(c, home.lasts);
  // Only what is on the card counts: a choice ticked and then gone, its bill changed elsewhere, is not one.
  const on = new Set([...picked].filter((k) => k === BRING || choices.some((x) => x.key === k)));
  const w = whatIf(c, usual, choices, on);
  const bring = bringWords(w, c);
  if (!bring) on.delete(BRING);
  const head = whatIfTitle(c, w, on.size > 0);
  const tap = (key: string) => setPicked((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });

  const start = (list: Choice[]) => { hold(); setWrote(false); setAt(0); setTodo(list); };
  const stop = () => { setTodo([]); done(); };
  /** On to the next ticked one. After the last, a message sent is waited on for the day; a bill taken out leaves a new gap to look at. */
  const next = (sent: boolean) => {
    const any = wrote || sent;
    setWrote(any);
    if (at + 1 < todo.length) return setAt(at + 1);
    if (any) put();
    setPicked(new Set());
    stop();
  };

  const x = todo[at];
  if (x) return <Step key={x.key} x={x} n={at + 1} of={todo.length} c={c} book={book} day={day} today={today} say={say} next={next} back={stop} />;

  const ticked = choices.filter((i) => on.has(i.key));
  // Nothing ticked, and somebody owes them: writing to them is one tap away, as it was before there was anything to tick.
  const ready = ticked.length ? ticked : on.size ? [] : choices.filter((i) => i.kind === 'debtor' && i.debtor.id !== asked?.id);
  const due = !on.size && c.bills.length === 1 ? c.bills[0].overdue : null;
  return (
    <section className="cp2-tcard cp2-if">
      <span className={`cp2-kick ${head.tone}`}>{head.kick}</span>
      <h2 aria-live="polite">{head.title}</h2>
      <Days w={w} c={c} />
      <p className="cp2-small">{due ? `It was due ${onDay(due, today)}. ` : ''}{countsLine(c, usual)}</p>
      <div className="cp2-if-rows" role="group" aria-label="What if you did this">
        {choices.map((i) => { const t = choiceWords(i, c); return <Row key={i.key} on={on.has(i.key)} title={t.title} sub={asked && i.key === `debtor:${asked.id}` ? asked.line : t.sub} tap={() => tap(i.key)} />; })}
        {bring && <Row on={on.has(BRING)} title={bring.title} sub={bring.sub} tap={() => tap(BRING)} />}
      </div>
      <div className="cp2-acts">
        {ready.length
          ? <button className="cp2-go" onClick={() => start(ready)}>{goLabel(ready)}</button>
          : <button className="cp2-go" onClick={() => book.openEntry({ kind: 'owe', start: { direction: 'in' } })}>Add who owes you</button>}
        <button className="cp2-quiet" onClick={put}>Not now</button>
      </div>
    </section>
  );
}

/* ─── One ticked choice, done ─────────────────────────────────────────────── */

function Step({ x, n, of, c, book, day, today, say, next, back }: {
  x: Choice; n: number; of: number; c: Cover; book: Book; day: Day; today: string; say: (m: string) => void; next: (sent: boolean) => void; back: () => void;
}) {
  const [id] = useState(newMoveId);
  const kick = <span className="cp2-kick blue">{of > 1 ? `${n} of ${of}` : 'You chose this'}</span>;
  if (x.kind === 'debtor') {
    const d = x.debtor;
    return (
      <section className="cp2-tcard">
        {kick}
        <h2>{choiceWords(x, c).title}.</h2>
        <Ask
          name={d.name} text={askMessage(c, d)} say={say} later={back} laterLabel="Back"
          sent={() => { void day.send({ action: 'asked', debt: d.id, name: d.name }); if (n === of) say('I’ll ask tomorrow whether it arrived.'); next(true); }}
        />
      </section>
    );
  }
  if (x.kind === 'move') {
    const b = x.bill;
    const src = b.src!;
    return (
      <section className="cp2-tcard">
        {kick}
        <h2>{moveTitle(b)}</h2>
        <Ask
          name={b.name} to={askedOf(b) ?? 'them'} text={moveMessage(b, x.to, c)} say={say} later={back} laterLabel="Back"
          sent={() => {
            void day.send({ action: 'bill_asked', id, kind: src.kind, ref: src.id, name: b.name, from: b.on, to: x.to });
            if (n === of) say('Tell me here what they say.');
            next(true);
          }}
        />
      </section>
    );
  }
  const name = billWord(x.bill.name);
  const every = x.bill.src?.every;
  const drop = async () => { if (await book.write({ action: 'delete', id: x.bill.src!.id }, `${x.bill.name.trim()} is off your bills.`)) next(false); };
  return (
    <section className="cp2-tcard">
      {kick}
      <h2>{every ? 'Cancel' : 'Leave out'} {name}.</h2>
      <p>{every
        ? 'Cancel it where you pay for it: this app cannot do that for you. Once you have, it comes off your bills here, this one and the ones after it.'
        : 'It comes off your bills here. You can add it again on Money when there is room for it.'}</p>
      <div className="cp2-acts">
        <button className="cp2-go" disabled={book.busy} onClick={() => void drop()}>{book.busy ? 'Saving…' : every ? 'I cancelled it' : 'Take it off my bills'}</button>
        <button className="cp2-quiet" onClick={back}>Back</button>
      </div>
    </section>
  );
}

/* ─── What they said ──────────────────────────────────────────────────────── */

/** A bill asked about: a yes moves it in the book first, and is kept as an answer only once it has moved. */
export function ReplyCard({ ask, book, day, today, put, back }: {
  ask: BillAsk; book: Book; day: Day; today: string; put: () => void;
  /** The gap is there again to look at: it was put away when the message went. */
  back: () => void;
}) {
  const what = replyBill(ask);
  const yes = async () => {
    if (!(await book.write({ action: 'move', kind: ask.src.kind, id: ask.src.id, to: ask.to, new: ask.id }, `${what} moved to ${dayLabel(ask.to)}.`))) return;
    if (await day.send({ action: 'bill_answer', id: ask.id, yes: true })) back();
  };
  const no = async () => { if (await day.send({ action: 'bill_answer', id: ask.id, yes: false })) back(); };
  return (
    <section className="cp2-tcard">
      <span className="cp2-kick">You asked {onDay(ask.on, today)}</span>
      <h2>{replyTitle(ask)}</h2>
      <p>{ask.src.kind === 'rhythm'
        ? `If so, it goes in your book for ${dayLabel(ask.to)} and comes off your balance that day.`
        : `If so, ${what.charAt(0).toLowerCase()}${what.slice(1)} moves to ${dayLabel(ask.to)}, here and on Money.`}</p>
      <div className="cp2-acts">
        <div className="cp2-two">
          <button className="cp2-go" disabled={book.busy} onClick={() => void yes()}>{book.busy ? 'Moving…' : 'Yes'}</button>
          <button className="cp2-go alt" disabled={book.busy} onClick={() => void no()}>No</button>
        </div>
        <button className="cp2-quiet" onClick={put}>No answer yet</button>
      </div>
    </section>
  );
}
