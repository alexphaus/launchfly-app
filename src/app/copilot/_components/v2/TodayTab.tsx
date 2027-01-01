'use client';
// Today: at most three cards, one at a time, then "That's all for today."
// lib/copilot/todaycards.ts says what is dealt and why it stops.
//
// The first card answers the only question worth opening a phone for in a bad
// week: will the balance cover the next bill, and if not, who can I ask. The sum
// is the book's own (money/cover.ts); the message is the person's to change and
// to send, from their own app (invariant 4) — the phone's share sheet, or
// WhatsApp where a browser has none. Nothing is sent from here.
//
// A card put away stays away for the day, on this phone. A day is short enough
// that another phone asking again is no harm, and it is one table fewer.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SLEPT, SLEPT_LABEL, dayOf, isOver, readLines, readTest, type DayTest, type Slept, type Verdict } from '@/lib/copilot/day';
import { bookMoney } from '@/lib/copilot/money/book';
import {
  afterLine, askMessage, beforeLine, billsWords, coverMoney, coverShare, coverTitle, dayWord, onDay, tightBy, whoLine, type Cover, type Debtor,
} from '@/lib/copilot/money/cover';
import { noticedLine, type Noticed } from '@/lib/copilot/noticed';
import { REST_KEY, askedLine, countLabel, lateMessage, lateTitle, todayView, type TodayCard, type TodayView } from '@/lib/copilot/todaycards';
import type { HomeData } from '@/lib/copilot/types';
import { local, newMoveId } from './bookLocal';
import { BalanceForm, type Book } from './MoneyTab';
import type { Day } from './useDay';

/* ─── What is put away for the day ────────────────────────────────────────── */

const goneKey = (pid: string) => `cp2.today.${pid}`;
function useGone(pid: string, today: string) {
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => {
    try {
      const k = JSON.parse(local.get(goneKey(pid)) ?? 'null') as { on?: string; gone?: unknown } | null;
      setGone(k?.on === today && Array.isArray(k.gone) ? k.gone.filter((x): x is string => typeof x === 'string') : []);
    } catch { setGone([]); }
  }, [pid, today]);
  const keep = useCallback((next: string[]) => { setGone(next); local.set(goneKey(pid), next.length ? JSON.stringify({ on: today, gone: next }) : null); }, [pid, today]);
  return { gone, put: (key: string) => keep([...new Set([...gone, key])]), again: () => keep([]) };
}

export type Today = ReturnType<typeof useTodayCards>;
/** Held by the shell: the header says how many are left, and another tab and back must not deal them again. */
export function useTodayCards(home: HomeData, book: Book, day: Day, today: string) {
  const { gone, put, again } = useGone(home.profile.id, today);
  const b = book.book;
  const cover = useMemo(() => coverFor(b?.ready ? b.cover : undefined, today), [b, today]);
  const view = useMemo(() => todayView({ today, cover, owed: b?.owed?.ready ? b.owed.lines : [], day: day.day, noticed: home.noticed ?? null, gone }), [today, cover, b, day.day, home.noticed, gone]);
  return { view, cover, put, again, label: b || book.error ? countLabel(view) : null };
}

/** The sum as it stands today: kept on the phone, "tomorrow" was written yesterday. One whose bill has gone by is no answer any more. */
function coverFor(c: Cover | undefined, today: string): Cover | null {
  if (!c) return null;
  if (c.on && c.on < today) return null;
  return c.today === today ? c : { ...c, today };
}

/* ─── The screen ──────────────────────────────────────────────────────────── */

export default function TodayTab({ home, book, day, t, today, online, say }: {
  home: HomeData; book: Book; day: Day; t: Today; today: string; online: boolean; say: (m: string) => void;
}) {
  const { load } = book;
  useEffect(() => { void load(); }, [load]);
  const b = book.book;
  const { view } = t;
  const card = view.cards[0] ?? null;
  const slept = day.day.sleep[today];
  const top = (
    <>
      <Stale book={book} online={online} waiting={book.outbox.unsent.length + day.waiting} />
      {day.day.unreadable ? <p className="cp2-strip">Sleep and tests could not be read: {day.day.unreadable}</p> : !slept && <SleepRow day={day} say={say} />}
    </>
  );

  // Nothing read yet, and nothing on this phone to draw from: said, rather than a day that looks empty.
  if (!b) {
    return (
      <div className="cp2-day">
        {top}
        {book.error
          ? <section className="cp2-tcard"><h2>{online ? 'Your money could not be read.' : 'You’re offline.'}</h2><p>{online ? book.error : 'Today needs to read your balance once on this phone. Open it again when you have a connection.'}</p><div className="cp2-acts"><button className="cp2-go" onClick={() => void load()}>Try again</button></div></section>
          : <section className="cp2-tcard wait" aria-busy="true"><h2>Adding up your week…</h2></section>}
      </div>
    );
  }
  return (
    <div className="cp2-day">
      {top}
      {!b.ready && <section className="cp2-tcard"><h2>Your money is not set up here yet.</h2><p>{b.notReady}</p></section>}
      {b.ready && (card
        ? <CardOf key={view.rest ? REST_KEY : card.key} card={card} t={t} home={home} book={book} day={day} today={today} say={say} />
        : <Done view={view} t={t} day={day} today={today} unknown={!t.cover && b.started} />)}
    </div>
  );
}

/** Drawn from this phone's copy: when it is from, and what is still waiting to go. Nothing when all is as the server has it. */
function Stale({ book, online, waiting }: { book: Book; online: boolean; waiting: number }) {
  if (online && !(book.error && book.book) && !waiting) return null;
  const at = book.asOf ? new Date(book.asOf).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
  const when = at ? ` This is from ${new Date(book.asOf!).toDateString() === new Date().toDateString() ? at : `${new Date(book.asOf!).toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${at}`}.` : '';
  const sent = waiting ? ` ${waiting} ${waiting === 1 ? 'thing' : 'things'} you logged ${waiting === 1 ? 'is' : 'are'} on this phone, waiting to be sent.` : '';
  const why = !online ? 'You’re offline.' : book.error && book.book ? `Could not update: ${book.error}` : '';
  return (
    <p className="cp2-strip" role="status">
      {`${why}${why ? when : ''}${sent}`.trim()}
      {online && book.error && <> <button className="cp2-tlink" onClick={() => void book.load()}>Try again</button></>}
    </p>
  );
}

function SleepRow({ day, say }: { day: Day; say: (m: string) => void }) {
  const tap = async (slept: Slept) => {
    if (await day.send({ action: 'sleep', slept }) && slept !== 'bad') say(slept === 'well' ? 'Good. Noted.' : 'Noted.');
  };
  return (
    <div className="cp2-sleep" role="group" aria-label="How did you sleep?">
      <span>How did you sleep?</span>
      <div>{SLEPT.map((s) => <button key={s} onClick={() => void tap(s)}>{SLEPT_LABEL[s]}</button>)}</div>
    </div>
  );
}

function Done({ view, t, day, today, unknown }: { view: TodayView; t: Today; day: Day; today: string; unknown: boolean }) {
  return (
    <section className="cp2-done">
      <h2>That’s all for today.</h2>
      <p>{unknown ? 'Your bills could not be worked out from this phone’s copy. They will be when you’re back online.' : view.rest ? 'Nothing else needs you. Rest.' : 'Nothing else needs you. Close the app and go live your day.'}</p>
      {view.had && <button className="cp2-tlink" onClick={t.again}>See today’s cards again</button>}
      {view.rest && <button className="cp2-tlink" onClick={() => void day.send({ action: 'sleep', slept: 'ok', on: today })}>I slept fine, show the rest</button>}
    </section>
  );
}

interface CardProps { t: Today; home: HomeData; book: Book; day: Day; today: string; say: (m: string) => void }

function CardOf({ card, ...p }: { card: TodayCard } & CardProps) {
  if (p.t.view.rest && card.kind === 'money') return <RestCard card={card} {...p} />;
  switch (card.kind) {
    case 'money': return <MoneyCard card={card} {...p} />;
    case 'late': return <LateCard card={card} {...p} />;
    case 'check': return <CheckCard card={card} {...p} />;
    case 'over': return <OverCard card={card} {...p} />;
    case 'noticed': return <NoticedCard n={card.noticed} cardKey={card.key} {...p} />;
  }
}

/* ─── The message, and sending it from their own app ──────────────────────── */

/**
 * The message as a bubble that can be typed in, and the ways out of the app
 * with it. `sent` runs when it has left — handed to the app they picked, or
 * copied and then said to be sent — and never on a share sheet closed unused.
 */
function Ask({ name, text, sent, later, laterLabel = 'Not now', dark, say }: {
  name: string; text: string; sent: () => void; later: () => void; laterLabel?: string; dark?: boolean; say: (m: string) => void;
}) {
  const [msg, setMsg] = useState(text);
  const [copied, setCopied] = useState(false);
  // Known only in the browser: until then the button is the one every browser has.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(typeof navigator.share === 'function'); }, []);
  const first = name.trim().split(/\s+/)[0];
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } }, [msg]);

  const share = async () => {
    try { await navigator.share({ text: msg }); sent(); } catch (e) {
      // Closed without picking an app is an answer too: nothing went, and nothing is said about it.
      if ((e as { name?: string })?.name !== 'AbortError') { setCanShare(false); say('This phone could not open your apps. Copy it instead.'); }
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(msg); setCopied(true); say(`Copied. Paste it to ${first}.`); } catch {
      // Refused outright in some in-app browsers: the words are selected, which is the next best thing.
      box.current?.focus(); box.current?.select(); say('This browser would not copy it. It is selected: copy it by hand.');
    }
  };
  return (
    <>
      <textarea ref={box} className={`cp2-bubble${dark ? ' dark' : ''}`} value={msg} rows={2} maxLength={600} aria-label={`Message to ${first}. You can change it.`} onChange={(e) => setMsg(e.target.value)} />
      <div className="cp2-acts">
        {copied ? <button className="cp2-go" onClick={sent}>I sent it</button>
          : canShare ? <button className="cp2-go" disabled={!msg.trim()} onClick={() => void share()}>Send to {first}</button>
          : <a className="cp2-go" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer" onClick={sent}>Open in WhatsApp</a>}
        <div className="cp2-acts2">
          <button className="cp2-quiet" disabled={!msg.trim()} onClick={() => void copy()}>{copied ? 'Copy again' : 'Copy message'}</button>
          <button className="cp2-quiet" onClick={later}>{laterLabel}</button>
        </div>
      </div>
    </>
  );
}

/* ─── The money card ──────────────────────────────────────────────────────── */

function Bar({ c }: { c: Cover }) {
  const s = coverShare(c);
  const words = billsWords(c);
  return (
    <div className="cp2-gap">
      <div className="track" role="img" aria-label={`${coverMoney(s.have, c.currency)} of ${coverMoney(s.need, c.currency, 'up')}`}><i style={{ width: `${Math.round(s.share * 100)}%` }} /></div>
      <div className="ends">
        <span>{c.before.count ? 'Left for it' : 'You have'} {coverMoney(s.have, c.currency)}</span>
        <span>{c.bills.length === 1 && !c.bills[0].owed ? words.charAt(0).toUpperCase() + words.slice(1) : 'Due'} {coverMoney(s.need, c.currency, 'up')}</span>
      </div>
    </div>
  );
}

/** The one to ask, when more than one is needed: a tap between names, one message each. */
function Names({ who, at, set }: { who: Debtor[]; at: number; set: (n: number) => void }) {
  if (who.length < 2) return null;
  return <div className="cp2-chips" role="group" aria-label="Message to">{who.map((d, n) => <button key={d.id} className={`cp2-chip${n === at ? ' on' : ''}`} aria-pressed={n === at} onClick={() => set(n)}>{d.name.trim().split(/\s+/)[0]}</button>)}</div>;
}

function MoneyCard({ card, t, home, book, day, today, say }: { card: Extract<TodayCard, { kind: 'money' }> } & CardProps) {
  const c = card.cover;
  const b = book.book!;
  const [at, setAt] = useState(0);
  // "Ask again" on somebody asked lately: the message comes back.
  const [again, setAgain] = useState(false);
  const put = () => t.put(card.key);
  // One more card after this, or the end: what the quiet button moves on to.
  if (c.state === 'start') {
    return (
      <section className="cp2-tcard">
        <span className="cp2-kick">Start here</span>
        <h2>{coverTitle(c)}</h2>
        <p>Your cash and what is in your accounts, added up. It is the one number everything here counts from.</p>
        <BalanceForm b={b} book={book} first />
        <div className="cp2-acts"><button className="cp2-quiet" onClick={put}>Not now</button></div>
      </section>
    );
  }
  if (c.state === 'nobill') {
    return (
      <section className="cp2-tcard">
        <span className="cp2-kick">Your next bill</span>
        <h2>{coverTitle(c)}</h2>
        <p>Add the next one, rent or anything else, and this card says whether {bookMoney(c.balance, c.currency)} covers it.</p>
        <div className="cp2-acts">
          <button className="cp2-go" onClick={() => book.openEntry({ kind: 'bill' })}>Add your next bill</button>
          <button className="cp2-quiet" onClick={put}>Not now</button>
        </div>
      </section>
    );
  }
  if (c.state === 'covered') {
    const tight = tightBy(c, home.lasts);
    return (
      <section className="cp2-tcard">
        <span className={`cp2-kick${tight ? ' needs' : ' ok'}`}>{tight ? 'Keep an eye on this' : 'Covered'}</span>
        <h2>{coverTitle(c)}</h2>
        <Bar c={c} />
        {tight
          ? <p>You usually spend about {coverMoney(tight.perDay, c.currency)} a day. At that pace you’d be about {coverMoney(tight.short, c.currency, 'up')} short by {dayWord(c.on!, today)}.</p>
          : <p>{afterLine(c)}</p>}
        <div className="cp2-acts"><button className="cp2-go" onClick={put}>{tight ? 'Got it' : 'Good'}</button></div>
      </section>
    );
  }

  const head = (
    <>
      <span className="cp2-kick needs">Needs you</span>
      <h2>{coverTitle(c)}</h2>
      <Bar c={c} />
      {beforeLine(c) && <p className="cp2-small">{beforeLine(c)}</p>}
      {c.bills[0]?.overdue && c.bills.length === 1 && <p className="cp2-small">It was due {onDay(c.bills[0].overdue, today)}.</p>}
    </>
  );
  if (card.asked && !again) {
    const { debtor, on } = card.asked;
    const line = b.owed.lines.find((l) => l.id === debtor.id);
    return (
      <section className="cp2-tcard">
        {head}
        <p><b>{askedLine(debtor.name, on, today)}</b> Has the {debtor.own ? bookMoney(debtor.own.amount, debtor.own.currency) : bookMoney(debtor.amount, c.currency)} arrived?</p>
        <div className="cp2-acts">
          <button className="cp2-go" disabled={!line} onClick={() => line && book.openEntry({ kind: 'pay', debt: line })}>Yes, log it</button>
          <div className="cp2-acts2">
            <button className="cp2-quiet" onClick={() => { setAt(Math.max(0, c.who.findIndex((d) => d.id === debtor.id))); setAgain(true); }}>Ask again</button>
            <button className="cp2-quiet" onClick={put}>Not yet</button>
          </div>
        </div>
      </section>
    );
  }
  const who = c.who[at] ?? c.who[0];
  if (!who) {
    return (
      <section className="cp2-tcard">
        {head}
        <p>Nobody on your list owes you money. Is a client or a friend still to pay you?</p>
        <div className="cp2-acts">
          <button className="cp2-go" onClick={() => book.openEntry({ kind: 'owe', start: { direction: 'in' } })}>Add who owes you</button>
          <button className="cp2-quiet" onClick={put}>Not now</button>
        </div>
      </section>
    );
  }
  return (
    <section className="cp2-tcard">
      {head}
      <p>{whoLine(c)}</p>
      <Names who={c.who} at={at} set={setAt} />
      <Ask
        key={who.id} name={who.name} text={askMessage(c, who)} say={say} later={put}
        sent={() => {
          void day.send({ action: 'asked', debt: who.id, name: who.name });
          // Somebody else still to ask for the same gap: straight on to them.
          if (at < c.who.length - 1) { setAt(at + 1); setAgain(true); return say(`Next, ${c.who[at + 1].name.trim().split(/\s+/)[0]}.`); }
          put();
          say('I’ll ask tomorrow whether it arrived.');
        }}
      />
    </section>
  );
}

/* ─── After a bad night ───────────────────────────────────────────────────── */

/** One card, dark, and nothing else. The money only when it is short: anything that can wait, waits. */
function RestCard({ card, t, book, day, today, say }: { card: Extract<TodayCard, { kind: 'money' }> } & CardProps) {
  const c = card.cover;
  const { waiting } = t.view;
  const put = () => t.put(REST_KEY);
  const who = c.state === 'short' && !card.asked ? c.who[0] ?? null : null;
  const wait = waiting ? `${waiting === 1 ? 'The other card waits' : `The other ${waiting} cards wait`} until you’ve slept.` : null;
  const fine = <button className="cp2-quiet" onClick={() => void day.send({ action: 'sleep', slept: 'ok', on: today })}>I slept fine</button>;
  if (who) {
    return (
      <section className="cp2-tcard dark">
        <span className="cp2-kick">Bad night</span>
        <h2>One thing today. It takes two minutes.</h2>
        <p>{coverTitle(c)} {who.name.trim().split(/\s+/)[0]} owes you {who.own ? bookMoney(who.own.amount, who.own.currency) : bookMoney(who.amount, c.currency)}.</p>
        <Ask name={who.name} text={askMessage(c, who)} dark say={say} later={put} laterLabel="Nothing today" sent={() => { void day.send({ action: 'asked', debt: who.id, name: who.name }); put(); }} />
        {wait && <p className="cp2-small">{wait}</p>}
      </section>
    );
  }
  const known = c.state === 'covered' || (c.state === 'short' && !!card.asked);
  return (
    <section className="cp2-tcard dark">
      <span className="cp2-kick">Bad night</span>
      <h2>Nothing you have to do today.</h2>
      <p>
        {c.state === 'covered' ? `${coverTitle(c)} Take it slow.`
          : card.asked ? `${askedLine(card.asked.debtor.name, card.asked.on, today)} There is nothing more to do about ${billsWords(c)} today.`
          : c.state === 'short' ? `${coverTitle(c)} That is real, and it is easier to think about after some sleep.`
          : 'Take it slow.'}
      </p>
      {wait && <p className="cp2-small">{wait}</p>}
      <div className="cp2-acts">
        {c.state === 'short' && !known && <button className="cp2-go" onClick={() => book.openEntry({ kind: 'owe', start: { direction: 'in' } })}>Add who owes you</button>}
        {known || c.state !== 'short' ? <button className="cp2-go" onClick={put}>OK</button> : <button className="cp2-quiet" onClick={put}>Nothing today</button>}
        {fine}
      </div>
    </section>
  );
}

/* ─── The others ──────────────────────────────────────────────────────────── */

function LateCard({ card, t, book, day, today, say }: { card: Extract<TodayCard, { kind: 'late' }> } & CardProps) {
  const [again, setAgain] = useState(false);
  const l = card.line;
  const put = () => t.put(card.key);
  return (
    <section className="cp2-tcard">
      <span className="cp2-kick needs">Needs you</span>
      <h2>{lateTitle(l)}</h2>
      {card.asked && !again ? (
        <>
          <p><b>{askedLine(l.name, card.asked, today)}</b> Has it arrived?</p>
          <div className="cp2-acts">
            <button className="cp2-go" onClick={() => book.openEntry({ kind: 'pay', debt: l })}>Yes, log it</button>
            <div className="cp2-acts2"><button className="cp2-quiet" onClick={() => setAgain(true)}>Ask again</button><button className="cp2-quiet" onClick={put}>Not yet</button></div>
          </div>
        </>
      ) : (
        <>
          <p>A short, friendly reminder is usually enough.</p>
          <Ask name={l.name} text={lateMessage(l, today)} say={say} later={put} sent={() => { void day.send({ action: 'asked', debt: l.id, name: l.name }); put(); say('I’ll ask tomorrow whether it arrived.'); }} />
        </>
      )}
    </section>
  );
}

function CheckCard({ card, t, day, today }: { card: Extract<TodayCard, { kind: 'check' }> } & CardProps) {
  const { test, on } = card;
  const answer = async (did: boolean) => { if (await day.send({ action: 'test_check', id: test.id, on, did })) t.put(card.key); };
  return (
    <section className="cp2-tcard">
      <span className="cp2-kick">Your test, day {dayOf(test, today)} of {test.days}</span>
      <h2>{test.what}. Did you do it {dayWord(on, today)}?</h2>
      <p>A missed day is fine. What matters is that the answer is true.</p>
      <div className="cp2-acts">
        <div className="cp2-two"><button className="cp2-go" onClick={() => void answer(true)}>Yes</button><button className="cp2-go alt" onClick={() => void answer(false)}>No</button></div>
        <button className="cp2-quiet" onClick={() => t.put(card.key)}>Skip it</button>
      </div>
    </section>
  );
}

function OverCard({ card, t, day, today, say }: { card: Extract<TodayCard, { kind: 'over' }> } & CardProps) {
  return (
    <section className="cp2-tcard">
      <span className="cp2-kick">Your test is over</span>
      <h2>{card.test.what}. Did it work for you?</h2>
      <Verdicts test={card.test} day={day} today={today} say={say} done={() => t.put(card.key)} />
      <div className="cp2-acts"><button className="cp2-quiet" onClick={() => t.put(card.key)}>Decide tomorrow</button></div>
    </section>
  );
}

/** What was counted, and the person's own word on it. Shared with the You screen, where a test can be finished early. */
export function Verdicts({ test, day, today, say, done }: { test: DayTest; day: Day; today: string; say: (m: string) => void; done: () => void }) {
  const last = lastAsked(test, today);
  const end = async (verdict: Verdict, said: string) => { if (await day.send({ action: 'test_end', id: test.id, verdict })) { say(said); done(); } };
  return (
    <>
      {last && (
        <div className="cp2-lastday">
          <span>Did you do it {dayWord(last, today)}?</span>
          <div><button className="cp2-chip" onClick={() => void day.send({ action: 'test_check', id: test.id, on: last, did: true })}>Yes</button><button className="cp2-chip" onClick={() => void day.send({ action: 'test_check', id: test.id, on: last, did: false })}>No</button></div>
        </div>
      )}
      {readLines(readTest(test, day.day)).map((l) => <p key={l}>{l}</p>)}
      <div className="cp2-acts">
        <button className="cp2-go" onClick={() => void end('works', 'Kept under what works for you.')}>It works for me</button>
        <div className="cp2-two">
          <button className="cp2-go alt" onClick={() => void end('stop', 'Noted as one to stop.')}>Stop doing it</button>
          <button className="cp2-go alt" onClick={() => void end('unsure', 'Fair enough. You can run it again.')}>Can’t tell</button>
        </div>
      </div>
    </>
  );
}
/** Yesterday, still unanswered, when that was a day of the test. */
function lastAsked(t: DayTest, today: string): string | null {
  const y = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const last = new Date(Date.parse(`${t.on}T00:00:00Z`) + (t.days - 1) * 86_400_000).toISOString().slice(0, 10);
  return y >= t.on && y <= last && t.checks[y] === undefined ? y : null;
}

function NoticedCard({ n, cardKey, t, day, say }: { n: Noticed; cardKey: string } & CardProps) {
  const running = day.day.tests.find((x) => x.state === 'testing' && !isOver(x, day.day.today));
  const most = Math.max(...n.bars.map((x) => x.value), 1);
  const start = async () => { if (await day.send({ action: 'test_start', id: newMoveId(), what: n.test })) { t.put(cardKey); say('Started. I’ll ask each morning whether you did it.'); } };
  return (
    <section className="cp2-tcard">
      <span className="cp2-kick blue">Noticed about you</span>
      <h2>{n.title}</h2>
      <div className="cp2-nbars">
        {n.bars.map((x, k) => (
          <div key={x.label}>
            <div className="l"><span>{x.label}</span><b>{x.said}</b></div>
            <i className={k ? 'two' : ''} style={{ width: `${Math.max(4, Math.round((x.value / most) * 100))}%` }} aria-hidden />
          </div>
        ))}
      </div>
      <p>{noticedLine(n)}</p>
      {running && <p className="cp2-small">You’re testing “{running.what}” until it is done, so this one waits its turn.</p>}
      <div className="cp2-acts">
        {!running && <button className="cp2-go" onClick={() => void start()}>Test it for 14 days</button>}
        {running && <button className="cp2-go" onClick={() => t.put(cardKey)}>OK</button>}
        <button className="cp2-quiet" onClick={() => { void day.send({ action: 'noticed_off', key: n.key }); t.put(cardKey); }}>Not useful</button>
      </div>
    </section>
  );
}
