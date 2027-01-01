'use client';
// The talk button, opened: say it or type it, and it is logged, answered or
// started here, on one sheet (lib/copilot/talk.ts tells which).
//
// The mic is the one the header had (VoiceLog.tsx), and the answers are the Ask
// sheet's own, counted from the person's rows. What is new is that a coffee and
// a question end in the same place, and that after a coffee the next bill is
// said again: that is the number the coffee moved.
//
// Hearing is never logging. An expense is shown back first and "Log it" is a
// tap, as it always was: a mishearing is caught here, not in the book.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ASKED, matchAsked, type Answer, type AskedId } from '@/lib/copilot/asked';
import { SLEPT_LABEL, type Slept } from '@/lib/copilot/day';
import { bookDayLabel, bookMoney } from '@/lib/copilot/money/book';
import { coverTitle } from '@/lib/copilot/money/cover';
import type { SpokenMove } from '@/lib/copilot/money/spoken';
import { TALK_SAY, talkOf } from '@/lib/copilot/talk';
import type { HomeData } from '@/lib/copilot/types';
import { countAsked } from '../AskSheet';
import type { Actions } from '../shared';
import type { Derived } from './derive';
import { IconMic } from './icons2';
import type { Book } from './MoneyTab';
import { canSpeak, useSpeech } from './Speak';
import type { Day } from './useDay';
import type { Voice } from './VoiceLog';

/** Something said or typed, for the sheet to take. `n` tells the same words said twice apart. */
export interface Said { n: number; text: string; aloud: boolean }

type Shown =
  | { kind: 'idle' }
  | { kind: 'busy'; heard: string; doing: string }
  | { kind: 'move'; move: SpokenMove; currency: string }
  | { kind: 'logged'; what: string; more: number[]; currency: string }
  | { kind: 'answer'; answer: Answer }
  | { kind: 'slept'; slept: Slept }
  | { kind: 'why'; why: string };

const QUESTIONS: AskedId[] = ['cover', 'owed', 'spent'];

export default function TalkSheet({ said, why, voice, book, day, home, d, actions, onSay, onClose, onDebt, onTest, onMove, onOther }: {
  said: Said | null;
  /** Why the mic stopped with nothing, when it did. */
  why: string | null;
  voice: Voice; book: Book; day: Day; home: HomeData; d: Derived; actions: Actions;
  onSay: (text: string) => void; onClose: () => void;
  onDebt: (x: { direction: 'in' | 'out'; name: string; amount: string; currency: string | null; heard: string }) => void;
  onTest: (what: string) => void;
  /** The whole add sheet, for a move with no amount heard or one to change. */
  onMove: (heard: string) => void;
  /** Nothing this sheet can end: the sort the mic always had takes it. */
  onOther: (heard: string) => Promise<void>;
}) {
  const [shown, setShown] = useState<Shown>({ kind: 'idle' });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const speech = useSpeech();
  const seq = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const b = book.book;

  // A sort can take a second or two: the words stay up while it does, and the sheet it ends in replaces this one.
  const other = (heard: string) => { setShown({ kind: 'busy', heard, doing: 'Working out where that goes…' }); void onOther(heard); };

  const ask = useCallback(async (heard: string, aloud: boolean, mine: number) => {
    const a = matchAsked(heard);
    if (!a) return other(heard);
    setShown({ kind: 'busy', heard, doing: 'Counting…' });
    const answer = await countAsked(a, home, d, () => actions.askRows().then((r) => (r.ok ? r.answers ?? [] : r.error ?? 'Could not count that')));
    if (mine !== seq.current) return;
    setShown({ kind: 'answer', answer });
    if (aloud && canSpeak()) speech.speak(answer.say);
    // The home, its derivation and the actions are new objects every render; an answer is counted from the ones it was asked with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);

  // Each thing said, taken once. The latest counts: an answer to an earlier one landing late does not replace it.
  const taken = useRef(0);
  useEffect(() => {
    if (!said || taken.current === said.n) return;
    taken.current = said.n;
    const mine = ++seq.current;
    setText('');
    const heard = said.text;
    const t = talkOf(heard, { today: home.recent.today, categories: b?.categories });
    switch (t.kind) {
      case 'sleep':
        void day.send({ action: 'sleep', slept: t.slept }).then((ok) => { if (ok && mine === seq.current) setShown({ kind: 'slept', slept: t.slept }); });
        return;
      case 'test': return onTest(t.what);
      case 'debt': return onDebt({ ...t, heard });
      case 'question': void ask(heard, said.aloud, mine); return;
      case 'money':
        // No book yet, or no balance in it: the add sheet knows how to say so and what to ask first.
        if (!t.move.amount || !b?.ready || !b.started) return onMove(heard);
        setShown({ kind: 'move', move: t.move, currency: t.move.currency ?? b.entry?.currency ?? b.currency });
        return;
      default: return other(heard);
    }
    // Keyed on what was said, and nothing else may take it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said]);

  // The mic stopped with nothing, or there is none: typing is the way in, so the field is ready for it.
  useEffect(() => { if (why) { setShown({ kind: 'why', why }); field.current?.focus({ preventScroll: true }); } }, [why]);
  useEffect(() => { if (voice.listening) { seq.current++; speech.stop(); setShown({ kind: 'idle' }); } }, [voice.listening]); // eslint-disable-line react-hooks/exhaustive-deps

  const log = async (m: SpokenMove, currency: string) => {
    setBusy(true);
    const what = `${m.note || m.category || (m.kind === 'in' ? 'Money in' : 'Spent')}, ${bookMoney(Number(m.amount), currency)}`;
    const body = { kind: m.kind, amount: m.amount, currency, on: m.on, category: m.category, note: m.note || (m.category ? '' : m.heard), repeat: null };
    const ok = await book.outbox.log(body, `Logged ${m.kind === 'out' ? '−' : '+'}${bookMoney(Number(m.amount), currency)}${m.note || m.category ? ` · ${m.note || m.category}` : ''}.`);
    setBusy(false);
    if (ok) setShown({ kind: 'logged', what, more: m.more, currency });
  };

  const again = (
    <button className="cp2-quiet" onClick={() => { setShown({ kind: 'idle' }); if (voice.supported) voice.toggle(); else field.current?.focus(); }}>Say something else</button>
  );

  if (voice.listening) {
    return (
      <div className="cp2-talk" aria-live="polite">
        <h3>Listening…</h3>
        <p className="cp2-heard">{voice.interim ? `“${voice.interim}”` : 'Say it the way you would text it.'}</p>
        <button className="cp2-bigmic on" onClick={voice.toggle} aria-label="Stop listening"><IconMic /></button>
      </div>
    );
  }
  switch (shown.kind) {
    case 'busy': return <div className="cp2-talk" aria-live="polite"><h3>{shown.doing}</h3><p className="cp2-heard">“{shown.heard}”</p></div>;
    case 'move': {
      const m = shown.move;
      return (
        <div className="cp2-talk" aria-live="polite">
          <p className="cp2-heard">“{m.heard}”</p>
          <h3>{m.kind === 'in' ? 'Came in' : 'Spent'}: {bookMoney(Number(m.amount), shown.currency)}</h3>
          <p className="desc">{[m.category, m.note && m.note !== m.category ? m.note : null, bookDayLabel(m.on, home.recent.today)].filter(Boolean).join(' · ')}</p>
          <button className="cp2-go" disabled={busy} onClick={() => void log(m, shown.currency)}>{busy ? 'Logging…' : 'Log it'}</button>
          <div className="cp2-acts2"><button className="cp2-quiet" onClick={() => onMove(m.heard)}>Change it</button>{again}</div>
        </div>
      );
    }
    case 'logged': {
      // Live from the book: it says the new balance once the server has the move, and that it is waiting until then.
      const waiting = book.outbox.unsent.length > 0;
      const c = b?.cover;
      return (
        <div className="cp2-talk" aria-live="polite">
          <span className="cp2-kick ok">Logged</span>
          <h3>{shown.what}</h3>
          <p className="desc">
            {waiting ? (book.outbox.sending ? 'Saving…' : 'Kept on this phone. It is sent when you’re back online.')
              : b?.balance ? `You have ${bookMoney(b.balance.amount, b.currency)} left.${c && (c.state === 'short' || c.state === 'covered') ? ` ${coverTitle(c)}` : ''}` : ''}
          </p>
          {shown.more.length > 0 && <p className="cp2-small">Also heard {shown.more.map((n) => bookMoney(n, shown.currency)).join(', ')}. Say {shown.more.length === 1 ? 'that one' : 'those'} next.</p>}
          <button className="cp2-go" onClick={onClose}>Done</button>
          {again}
        </div>
      );
    }
    case 'answer': {
      const a = shown.answer;
      return (
        <div className="cp2-talk" aria-live="polite">
          <p className="cp2-heard">{a.asked}</p>
          <h3>{a.title}</h3>
          {a.lines.map((l) => <p key={l} className="desc">{l}</p>)}
          {a.counted && <p className="cp2-small">{a.counted}</p>}
          <button className="cp2-go" onClick={onClose}>Done</button>
          <div className="cp2-acts2">
            {speech.supported && <button className="cp2-quiet" onClick={() => (speech.speaking ? speech.stop() : speech.speak(a.say))}>{speech.speaking ? 'Stop' : 'Read it aloud'}</button>}
            {again}
          </div>
          {speech.error && <p className="cp2-small">{speech.error}</p>}
        </div>
      );
    }
    case 'slept':
      return (
        <div className="cp2-talk" aria-live="polite">
          <span className="cp2-kick ok">Noted</span>
          <h3>{shown.slept === 'bad' ? 'You slept badly.' : shown.slept === 'ok' ? 'You slept OK.' : 'You slept well.'}</h3>
          <p className="desc">{shown.slept === 'bad' ? 'Today is one card, and the rest can wait.' : `Kept for today as “${SLEPT_LABEL[shown.slept]}”.`}</p>
          <button className="cp2-go" onClick={() => { onClose(); actions.setTab('today'); }}>Done</button>
        </div>
      );
  }
  return (
    <div className="cp2-talk">
      <h3>Say anything</h3>
      {shown.kind === 'why' ? <p className="cp2-bad" role="alert">{shown.why}</p> : <p className="desc">It logs it, answers it, or starts it.</p>}
      <form className="cp2-type" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSay(text.trim()); }}>
        <input ref={field} className="cp2-field" value={text} maxLength={300} placeholder="Or type it: coffee 115" aria-label="What happened, or what you want to know" enterKeyHint="go" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        {text.trim() ? <button type="submit" className="cp2-send">Go</button>
          : voice.supported && <button type="button" className="cp2-bigmic" onClick={voice.toggle} aria-label="Talk"><IconMic /></button>}
      </form>
      <p className="cp2-flabel">Things you can say</p>
      <p className="cp2-saylist">{TALK_SAY.map((x) => <q key={x}>{x}</q>)}</p>
      <p className="cp2-flabel">Or ask</p>
      <div className="cp2-asks">{QUESTIONS.map((id) => <button key={id} onClick={() => onSay(ASKED[id].q)}>{ASKED[id].q}</button>)}</div>
    </div>
  );
}
