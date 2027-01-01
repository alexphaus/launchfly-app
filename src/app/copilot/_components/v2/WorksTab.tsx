'use client';
// You: what works for you, what you are testing, what to stop. Three words, and
// every one of them the person's own (lib/copilot/day.ts).
//
// The screen this replaces was the numbers, a review of the week, goals and the
// settings. All of it is still here, one tap down under "Records and settings"
// (YouTab.tsx), and the older screens — Decide, System — are one tap below that:
// off the main screens, not gone.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  SLEPT, SLEPT_LABEL, TEST_IDEAS, TEST_MAX, VERDICT_LABEL, dayOf, isOver, lastDay, readLines, readTest, runningTest, type DayTest,
} from '@/lib/copilot/day';
import { shiftDay } from '@/lib/copilot/focus';
import { dayWord } from '@/lib/copilot/money/cover';
import { dayLabel } from '@/lib/copilot/money/ledger';
import { NOTICED_MIN_DAYS } from '@/lib/copilot/noticed';
import type { HomeData } from '@/lib/copilot/types';
import Sheet from '../Sheet';
import { newMoveId } from './bookLocal';
import { IconChevron } from './icons2';
import { Verdicts } from './TodayTab';
import type { Day } from './useDay';

/** What the sheet over You is open on. `what`: words said to the mic, or a pattern noticed. */
export type TestSheet = { kind: 'start'; what?: string } | { kind: 'add' } | { kind: 'test'; id: string } | { kind: 'finish'; id: string };

export default function WorksTab({ home, day, today, say, open, onRecords }: {
  home: HomeData; day: Day; today: string; say: (m: string) => void; open: (s: TestSheet) => void; onRecords: () => void;
}) {
  const d = day.day;
  const test = runningTest(d);
  const rest = d.tests.filter((t) => t.state !== 'testing');
  const list = (['works', 'stop', 'unsure'] as const).flatMap((s) => rest.filter((t) => t.state === s));
  return (
    <div className="cp2-works">
      {d.unreadable && <div className="cp2-strip">What you told it could not be read: {d.unreadable}</div>}
      {test ? <Running t={test} day={day} today={today} open={open} /> : (
        <section className="cp2-panel">
          <h2>{list.length ? 'Try something new' : 'Find out what works for you'}</h2>
          <p>Pick one thing and do it for 14 days. One tap a morning says whether you did, and at the end you say if it is worth keeping.</p>
          <div className="cp2-chips" role="group" aria-label="Ideas to test">
            {TEST_IDEAS.filter((i) => !d.tests.some((t) => t.what.toLowerCase() === i.toLowerCase())).map((i) => <button key={i} className="cp2-chip" onClick={() => open({ kind: 'start', what: i })}>{i}</button>)}
          </div>
          <button className="cp2-go" onClick={() => open({ kind: 'start' })}>Start a 14-day test</button>
        </section>
      )}

      {list.length > 0 && (
        <section className="cp2-links" aria-label="What works and what to stop">
          {list.map((t) => (
            <button key={t.id} onClick={() => open({ kind: 'test', id: t.id })}>
              <span className="main"><b>{t.what}</b><span>{detail(t, day)}</span></span>
              <span className={`cp2-pill ${t.state}`}>{VERDICT_LABEL[t.state as 'works' | 'stop' | 'unsure']}</span>
            </button>
          ))}
        </section>
      )}
      <button className="cp2-tlink left" onClick={() => open({ kind: 'add' })}>Add something you already know</button>

      <Sleep home={home} day={day} today={today} say={say} />

      <section className="cp2-links">
        <button onClick={onRecords}>
          <span className="main"><b>Records and settings</b><span>{home.account.email ? 'Your numbers, goals, statements, accounts and the older screens' : 'On this phone only. Add your email there so you don’t lose it'}</span></span>
          <IconChevron />
        </button>
      </section>
    </div>
  );
}

function detail(t: DayTest, day: Day): string {
  if (t.said) return `You said so on ${dayLabel(t.on)}`;
  const r = readTest(t, day.day);
  return `Tested from ${dayLabel(t.on)}. ${r.answered ? `Did it ${r.did} of ${r.answered} days` : 'No days answered'}`;
}

/** The one being tested: fourteen marks, yesterday's question if it is still open, and the way to end it. */
function Running({ t, day, today, open }: { t: DayTest; day: Day; today: string; open: (s: TestSheet) => void }) {
  const over = isOver(t, today);
  const r = readTest(t, day.day);
  const marks = Array.from({ length: t.days }, (_, k) => {
    const on = shiftDay(t.on, k);
    return { on, state: t.checks[on] === true ? 'did' : t.checks[on] === false ? 'not' : on < today ? 'open' : 'ahead' };
  });
  // Any of the last few days can still be answered here: Today asks about yesterday alone.
  const open3 = marks.filter((m) => m.state === 'open' && m.on >= shiftDay(today, -3));
  return (
    <section className="cp2-panel">
      <div className="cp2-topline"><span className="cp2-kick">{over ? 'Test finished' : `Day ${dayOf(t, today)} of ${t.days}`}</span><span className="cp2-pill testing">Testing</span></div>
      <h2>{t.what}</h2>
      <div className="cp2-marks" role="img" aria-label={`Did it ${r.did} of ${r.answered} days answered`}>{marks.map((m) => <i key={m.on} className={m.state} />)}</div>
      {open3.map((m) => (
        <div key={m.on} className="cp2-lastday">
          <span>Did you do it {dayWord(m.on, today)}?</span>
          <div>
            <button className="cp2-chip" onClick={() => void day.send({ action: 'test_check', id: t.id, on: m.on, did: true })}>Yes</button>
            <button className="cp2-chip" onClick={() => void day.send({ action: 'test_check', id: t.id, on: m.on, did: false })}>No</button>
          </div>
        </div>
      ))}
      <p>{over ? 'All 14 days are done. What did it do for you?' : t.on === today ? 'Started today. Tomorrow morning I’ll ask if you did it.' : `${readLines(r)[0]} It runs to ${dayLabel(lastDay(t))}.`}</p>
      <button className={`cp2-go${over ? '' : ' alt'}`} onClick={() => open({ kind: 'finish', id: t.id })}>{over ? 'Say how it went' : 'Finish it now'}</button>
    </section>
  );
}

/** Last night's answer, changeable, and how far the record is from being able to say anything. */
function Sleep({ home, day, today, say }: { home: HomeData; day: Day; today: string; say: (m: string) => void }) {
  const n = Object.keys(day.day.sleep).length;
  const now = day.day.sleep[today];
  if (day.day.unreadable) return null;
  return (
    <section className="cp2-panel">
      <h2>How you slept</h2>
      <div className="cp2-chips" role="group" aria-label="How did you sleep last night?">
        {SLEPT.map((s) => <button key={s} className={`cp2-chip${now === s ? ' on' : ''}`} aria-pressed={now === s} onClick={() => void day.send({ action: 'sleep', slept: s }).then((ok) => { if (ok && now) say('Changed.'); })}>{SLEPT_LABEL[s]}</button>)}
      </div>
      <p>
        {home.noticed ? 'There is something to see about this on Today.'
          : n >= NOTICED_MIN_DAYS ? `${n} mornings answered. Nothing in them stands out from chance, so there is nothing to tell you yet.`
          : n ? `${n} ${n === 1 ? 'morning' : 'mornings'} answered. With at least ${NOTICED_MIN_DAYS}, and good and bad nights among them, I can look at whether sleep changes what you spend.`
          : `One tap a morning. After ${NOTICED_MIN_DAYS} or more I can look at whether sleep changes what you spend, and not before.`}
      </p>
    </section>
  );
}

/* ─── The sheets ──────────────────────────────────────────────────────────── */

export function TestSheets({ sheet, close, day, today, say, open }: {
  sheet: TestSheet | null; close: () => void; day: Day; today: string; say: (m: string) => void; open: (s: TestSheet) => void;
}) {
  // The body stays mounted while it slides out.
  const last = useRef<TestSheet | null>(null);
  if (sheet) last.current = sheet;
  const s = sheet ?? last.current;
  const t = s && 'id' in s ? day.day.tests.find((x) => x.id === s.id) ?? null : null;
  let body: ReactNode = null;
  if (s?.kind === 'start' || s?.kind === 'add') body = <NewTest key={`${s.kind}${'what' in s ? s.what ?? '' : ''}`} s={s} close={close} day={day} today={today} say={say} on={!!sheet} />;
  else if (s?.kind === 'finish' && t) {
    body = (
      <div className="cp2-form">
        <h3>{t.what}. Did it work for you?</h3>
        {!isOver(t, today) && <p className="desc">Day {dayOf(t, today)} of {t.days}. You can finish early: what you saw still counts.</p>}
        <Verdicts test={t} day={day} today={today} say={say} done={close} />
      </div>
    );
  } else if (s?.kind === 'test' && t) body = <Kept t={t} day={day} close={close} say={say} open={open} />;
  return <Sheet open={!!sheet} onClose={close}>{body}</Sheet>;
}

function NewTest({ s, close, day, today, say, on }: { s: Extract<TestSheet, { kind: 'start' | 'add' }>; close: () => void; day: Day; today: string; say: (m: string) => void; on: boolean }) {
  const [what, setWhat] = useState(s.kind === 'start' ? s.what ?? '' : '');
  const [verdict, setVerdict] = useState<'works' | 'stop'>('works');
  const [busy, setBusy] = useState(false);
  const id = useRef(newMoveId());
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (on && !what) field.current?.focus({ preventScroll: true }); /* as it opens, and not again */ }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = runningTest(day.day);
  const save = async () => {
    setBusy(true);
    const ok = await day.send(s.kind === 'start' ? { action: 'test_start', id: id.current, what } : { action: 'test_add', id: id.current, what, verdict });
    setBusy(false);
    if (ok) { say(s.kind === 'start' ? 'Started. I’ll ask each morning whether you did it.' : 'Added.'); close(); }
  };
  if (s.kind === 'start' && running) {
    return (
      <div className="cp2-form">
        <h3>One test at a time</h3>
        <p className="desc">You’re testing “{running.what}” until {dayLabel(lastDay(running))}. With two at once you can’t tell which one helped. Finish that one first, and this can be next.</p>
        <button className="cp-btn primary block" onClick={close}>OK</button>
      </div>
    );
  }
  return (
    <div className="cp2-form">
      <h3>{s.kind === 'start' ? 'Test one thing for 14 days' : 'Something you already know'}</h3>
      <p className="desc">{s.kind === 'start' ? `Small and the same every day works best. It runs from today to ${dayLabel(shiftDay(today, 13))}.` : 'It goes on your list as you say it, marked as yours and not as tested.'}</p>
      <input ref={field} className="cp2-field" value={what} maxLength={TEST_MAX} placeholder={s.kind === 'start' ? 'In bed by 11' : 'A walk before work'} aria-label={s.kind === 'start' ? 'What you will test' : 'What it is'} onChange={(e) => setWhat(e.target.value)} />
      {s.kind === 'add' && (
        <div className="cp2-chips" role="group" aria-label="Does it work for you">
          <button className={`cp2-chip${verdict === 'works' ? ' on' : ''}`} aria-pressed={verdict === 'works'} onClick={() => setVerdict('works')}>It works for me</button>
          <button className={`cp2-chip${verdict === 'stop' ? ' on' : ''}`} aria-pressed={verdict === 'stop'} onClick={() => setVerdict('stop')}>I should stop it</button>
        </div>
      )}
      <button className="cp-btn primary block" disabled={busy || !what.trim()} onClick={() => void save()}>{busy ? 'Saving…' : s.kind === 'start' ? 'Start today' : 'Add it'}</button>
    </div>
  );
}

/** One that has its word: what was counted, the chance to run it again, and the way off the list. */
function Kept({ t, day, close, say, open }: { t: DayTest; day: Day; close: () => void; say: (m: string) => void; open: (s: TestSheet) => void }) {
  const [sure, setSure] = useState(false);
  const word = async (verdict: 'works' | 'stop') => { if (await day.send({ action: 'test_end', id: t.id, verdict })) { say('Changed.'); close(); } };
  return (
    <div className="cp2-form">
      <span className={`cp2-pill ${t.state}`}>{VERDICT_LABEL[t.state as 'works' | 'stop' | 'unsure']}</span>
      <h3>{t.what}</h3>
      {t.said ? <p className="desc">You said so on {dayLabel(t.on)}. It has not been tested here.</p>
        : readLines(readTest(t, day.day)).map((l) => <p key={l} className="desc">{l}</p>)}
      <button className="cp-btn primary block" onClick={() => open({ kind: 'start', what: t.what })}>{t.said ? 'Test it for 14 days' : 'Run it again'}</button>
      {!t.said && t.state !== 'works' && <button className="cp-btn block" onClick={() => void word('works')}>It does work for me</button>}
      {!t.said && t.state !== 'stop' && <button className="cp-btn block" onClick={() => void word('stop')}>It is one to stop</button>}
      <button className="cp2-quiet" onClick={() => { if (!sure) return setSure(true); void day.send({ action: 'test_remove', id: t.id }).then((ok) => { if (ok) { say('Taken off your list.'); close(); } }); }}>{sure ? 'Tap again to take it off' : 'Take it off the list'}</button>
    </div>
  );
}
