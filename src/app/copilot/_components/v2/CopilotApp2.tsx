'use client';
// The app at /copilot2: three screens, one question each, and one button to
// talk to.
//
//   Today    what needs me: at most three cards, one at a time, the money
//            first, and then an end (TodayTab.tsx, lib/copilot/todaycards.ts)
//   Money    where is my money: log a move, the list under the balance, the
//            calendar, what is owed (MoneyTab.tsx)
//   You      what works for me, what I am testing, what to stop (WorksTab.tsx)
//
// The round button beside them takes anything said or typed: it logs it,
// answers it or starts it (TalkSheet.tsx, lib/copilot/talk.ts).
//
// Why it is this small (January 2027). Its owner used the Money tab every day
// and opened the other two and found nothing to do there: a pile of businesses
// with no bottom and a count of bets that did not pay the rent. So the app
// starts from the thing it was opened for. What can go wrong this week is the
// rent, and the rows that say so were already here.
//
// Three more screens are kept and reached from You: `records` (the numbers,
// goals, accounts and settings that were You), `swipe` (Decide, the deck) and
// `proof` (System, the bets). Every route, push and shortcut that names one of
// them still opens it (ALIAS), and their data, routes and nightly run are as
// they were. What changed is that nothing runs for them just because the app
// was opened: today's call, a first search and the plan are made when one of
// the screens that deals them is (WORKING_TABS). Opening Money for a coffee
// used to spend a model call on a pile nobody was going to look at.
//
// The data, the routes, the sheets and every action are shared with the older
// shells at /copilot and /lifeos — useCopilot — and only the arrangement is
// this file's.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchStage } from '@/lib/copilot/matches';
import { nightlyInFlight, nightlyView } from '@/lib/copilot/nightly';
import { clearlyMoney, readByRules } from '@/lib/copilot/tell';
import { deckIntent } from '@/lib/copilot/walk';
import type { HomeData } from '@/lib/copilot/types';
import Sheet from '../Sheet';
import SheetContent from '../SheetContent';
import type { Actions, Tab2 } from '../shared';
import { sheetKey, useCopilot } from '../useCopilot';
import { useDerived, type Derived } from './derive';
import { IconBack, IconChevron, IconHeadphones, IconMic } from './icons2';
import ProofTab from './ProofTab';
import MoneyTab, { BookFab, BookSheet, MoneyTabGuard, useBook } from './MoneyTab';
import YouTab from './YouTab';
import SwipeTab, { type DeckHandle } from './SwipeTab';
import TalkSheet, { type Said } from './TalkSheet';
import TodayTab, { useTodayCards } from './TodayTab';
import WorksTab, { TestSheets, type TestSheet } from './WorksTab';
import { useDay, useOnline, useToday } from './useDay';
import { canListen, useVoice } from './VoiceLog';
import { canSpeak } from './Speak';
import { openReading } from './TellSheets';

/** The nav: three words, no icons to learn. */
const TABS: Tab2[] = ['today', 'money', 'you'];
// Decide and System keep the keys `swipe` and `proof`, because every route,
// shortcut, push and file that names them already does.
const LABEL: Record<Tab2, string> = { today: 'Today', money: 'Money', you: 'What works for you', records: 'Records and settings', swipe: 'Decide', proof: 'System' };
const NAV_LABEL: Partial<Record<Tab2, string>> = { you: 'You' };
/** Where the arrow beside the title goes, on a screen that is not on the nav. */
const BACK: Partial<Record<Tab2, Tab2>> = { records: 'you', swipe: 'records', proof: 'records' };
/** The screens that show the day's call, the businesses found and the plan: opening one is what has them made. */
const WORKING_TABS: readonly Tab2[] = ['swipe', 'proof'];
/** After the last move logged in a burst, the rest of the app re-reads runway once, not once per coffee. */
const HOME_AFTER_BOOK_MS = 4_000;
/** Back in the app after this long, the balance is read again: a figure from this morning is not this evening's. */
const REREAD_AFTER_MS = 5 * 60_000;
/**
 * Every tab name either shell has ever used, mapped onto this one. A push or an
 * installed shortcut carrying `?tab=working` lands somewhere sensible here too.
 */
const ALIAS: Record<string, Tab2> = {
  // What needs me, under each of its names.
  today: 'today', now: 'today', path: 'today', needs: 'today',
  // The deck was Matches, then Swipe, then Decide: a link naming any of them was sent about what is in the pile.
  decide: 'swipe', inbox: 'swipe', swipe: 'swipe', deck: 'swipe', triage: 'swipe',
  matches: 'swipe', pipeline: 'swipe', opportunities: 'swipe', signals: 'swipe',
  // Work and the Lab were tabs until Proof replaced both, Proof became Engine and Engine is System; any of them opens it.
  proof: 'proof', engine: 'proof', system: 'proof', work: 'proof', business: 'proof', assets: 'proof', history: 'proof',
  lab: 'proof', bets: 'proof', bet: 'proof', experiments: 'proof', workflow: 'proof',
  money: 'money', book: 'money', cash: 'money',
  you: 'you', tests: 'you',
  records: 'records', settings: 'records', working: 'records',
};

/**
 * Draw the plan when one of the screens that uses it finds the person said
 * something it has not heard — a goal, a note, a changed day — or there is no
 * plan yet: the call Decide deals is picked from the plan, and a plan that never
 * redraws is a call that never changes. Once per thing said: the key is what was
 * due and the plan it was due against, so a draw that fails to start is not
 * retried on every render. roadmapDue already holds off for an hour after a
 * failed draw, and the route caps the day.
 */
function usePlanDraw(home: HomeData, d: Derived, actions: Actions, on: boolean) {
  const asked = useRef<string | null>(null);
  const due = on ? d.path.planDue : null;
  const key = due ? `${due}:${home.roadmap?.current?.id ?? ''}:${home.roadmap?.latest?.id ?? ''}:${home.contextCount}:${home.goals.length}` : null;
  useEffect(() => {
    if (!due || !key || asked.current === key) return;
    asked.current = key;
    void actions.drawRoadmap(due);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Today's title is the day: the screen is about this one, and says which. */
const weekday = (today: string) => new Date(`${today}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

export default function CopilotApp2({ initial }: { initial: HomeData }) {
  const { home, tab, setTab, actions, sheet, sheetOpen, dismissSheets, briefing, finding, toast, mainRef, say, refresh, arrival, clearArrival } =
    useCopilot<Tab2>(initial, { initialTab: 'today', alias: ALIAS, workOn: WORKING_TABS });
  const today = useToday(home.profile.timezone, home.recent.today);
  const online = useOnline();
  // A logged move changes runway, which the other screens read off the home load.
  const homeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMoved = useCallback(() => {
    if (homeTimer.current) clearTimeout(homeTimer.current);
    homeTimer.current = setTimeout(() => {
      refresh().catch((e: unknown) => say(`Logged, but the other screens did not update: ${e instanceof Error ? e.message : String(e)}`));
    }, HOME_AFTER_BOOK_MS);
  }, [refresh, say]);
  const book = useBook(home.profile.id, say, onMoved);
  const day = useDay(home.profile.id, home.day, today, say);
  const cards = useTodayCards(home, book, day, today);

  // A new day while the app stayed open, or back in it after a while: the
  // figures are read again. A read that fails is not said here — the strip on
  // Today says how old the figures are, and the Money tab its own error.
  const { load } = book;
  const readOn = useRef({ day: today, at: Date.now() });
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      const was = readOn.current;
      if (was.day === today && Date.now() - was.at < REREAD_AFTER_MS) return;
      readOn.current = { day: today, at: Date.now() };
      void load();
      if (was.day !== today) refresh().catch(() => undefined);
    };
    again();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [today, load, refresh]);

  // The book's sheet opens from any screen, so the book loads as it is asked
  // for. The sheet says "Opening your book…" until it is there.
  const logMove = (heard?: string) => {
    if (!book.book) void book.load();
    book.openEntry(heard ? { kind: 'add', heard } : { kind: 'add' });
  };
  // The book's own sheet, from a sort or the chooser: whatever sheet asked goes first.
  const openMoney = (heard: string) => { dismissSheets(); logMove(heard); };

  // Decide's pile, for what the mic asks of it there: why the card on top is there, or to be walked through.
  const deck = useRef<DeckHandle | null>(null);
  const [deckLine, setDeckLine] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);
  // The walk needs a voice and an ear: where the browser has neither, there is no button promising one (invariant 7).
  const [canWalk, setCanWalk] = useState(false);
  useEffect(() => { setCanWalk(canSpeak() && canListen()); }, []);

  /* ─── The talk button ─── */
  const [talking, setTalking] = useState(false);
  // Read when the mic answers, which is after the render that opened it: a sheet closed while listening wants nothing logged.
  const talkOn = useRef(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const tells = useRef(0);
  const closeTalk = useCallback(() => { talkOn.current = false; tells.current++; setTalking(false); }, []);
  const hear = (heard: string, aloud: boolean) => {
    if (!talkOn.current) return;
    // On Decide, "why this?" is about the card on top, and "walk me through" is the pile read aloud (walk.ts).
    const intent = tab === 'swipe' ? deckIntent(heard) : null;
    if (intent && deck.current) { closeTalk(); return intent === 'why' ? deck.current.why() : deck.current.walk(); }
    setSaid({ n: Date.now(), text: heard, aloud });
  };
  const voice = useVoice({
    // The book loads as it starts listening: by the time the words are in, the categories they are read against usually are too.
    onStart: () => { setWhy(null); tells.current++; if (!book.book) void book.load(); },
    onHeard: (text) => hear(text, true),
    // Whatever stopped it, the sheet is open with a field to type in, so a failed mic never costs the move.
    onFailed: (reason) => { if (talkOn.current) setWhy(reason); },
  });
  const openTalk = () => {
    dismissSheets(); book.closeEntry(); setTestSheet(null);
    setWhy(null); talkOn.current = true; setTalking(true);
    // Listening from the tap itself: a browser lets a mic open only while it is being touched.
    if (voice.supported) { if (!voice.listening) voice.toggle(); } else if (!book.book) void book.load();
  };
  const shutTalk = () => { closeTalk(); if (voice.listening) voice.toggle(); };
  // What the sheet cannot end itself — a conversation, a sale, a note for the plan — is sorted as the mic always sorted it (tell.ts).
  const tell = async (heard: string) => {
    // Something said after a sort began is the one that counts: the older one's answer is dropped.
    const n = ++tells.current;
    const categories = book.book?.categories;
    const open = (r: Parameters<typeof openReading>[0]) => { closeTalk(); openReading(r, { actions, openMoney }); };
    if (clearlyMoney(heard, home.recent.today, categories)) { closeTalk(); return logMove(heard); }
    const byRules = (because: string | null) => open({ meta: { heard, by: 'rules', why: because }, told: readByRules(heard, home.recent.today, categories) });
    // No model on this server: the app's own rules sort it here, with no round trip to be told so.
    if (!home.ai) return byRules(null);
    const r = await actions.tell(heard, categories);
    if (n !== tells.current) return;
    // The sort did not come back at all — offline, a failed request: the rules
    // sort it, and the sheet says why (invariant 13). What was said is never lost.
    if (r.ok && r.reading) open(r.reading);
    else byRules(`The sort did not come back (${r.error ?? 'no answer'}), so the app’s own rules sorted it.`);
  };
  const [testSheet, setTestSheet] = useState<TestSheet | null>(null);
  const closeTest = useCallback(() => setTestSheet(null), []);

  const d = useDerived(home);
  usePlanDraw(home, d, actions, WORKING_TABS.includes(tab));
  const nightly = home.nightly?.run && nightlyInFlight(home.nightly.run, new Date()) ? nightlyView(home.nightly.run, new Date()) : null;
  // Decide's line is the pile's own, from the deck; what is running is said in it, since the deck covers the banner.
  const busy = nightly?.state === 'running' ? 'nightly run going' : finding ? 'looking for more' : briefing ? 'picking today’s call' : null;
  const under = tab === 'swipe' ? [deckLine, busy].filter(Boolean).join(' · ') || null : tab === 'proof' ? d.status.proof : null;
  const back = BACK[tab];
  // Where the week's review sends someone about their matches: the new ones to
  // the deck, everyone already written to into the outreach sheet, on the stage
  // that was asked for — "send the drafts" lands on To send.
  const openMatches = (s: MatchStage) => {
    if (s === 'new') setTab('swipe');
    else actions.openSheet({ kind: 'outreach', stage: s });
  };

  return (
    <div className={`cp-frame cp2-frame${tab === 'swipe' ? ' cp2-swiping' : ''}${tab === 'money' ? ' cp2-booking' : ''}`}>
      <header className="cp-header cp2-top">
        {back && <button className="cp2-back" onClick={() => setTab(back)} aria-label={`Back to ${back === 'you' ? 'You' : LABEL[back]}`}><IconBack /></button>}
        <div className="cp2-header-text">
          <h1>{tab === 'today' ? weekday(today) : LABEL[tab]}</h1>
          {under && <p>{under}</p>}
        </div>
        <div className="cp-header-right">
          {tab === 'today' && cards.label && <span className="cp2-count" role="status">{cards.label}</span>}
          {/* How long the money lasts opens on how it was worked out. */}
          {tab === 'money' && d.status.money && book.book?.started && <button className="cp2-lasts" onClick={() => actions.openSheet({ kind: 'finance' })}>{d.status.money}</button>}
          {tab === 'swipe' && canWalk && (
            <button
              className={`cp2-walk-btn${walking ? ' on' : ''}`} onClick={() => deck.current?.walk()} aria-pressed={walking}
              aria-label={walking ? 'Stop reading the pile aloud' : 'Read the pile aloud and answer by voice'}
            >
              <IconHeadphones />
            </button>
          )}
        </div>
      </header>

      <main className="cp-content" ref={mainRef}>
        {/* The nightly pass runs for minutes after its tap has returned, so it is
            said on the screens it works for, not only on the row that started it. */}
        {(tab === 'proof' || tab === 'records') && (nightly?.state === 'running'
          ? <div className="cp-banner"><span className="dot" />Nightly run · {nightly.stepN ? `${nightly.stepN} of ${nightly.of} · ` : ''}{nightly.doing}</div>
          : (briefing || finding) && <div className="cp-banner"><span className="dot" />{finding ? 'Finding real matches' : 'Building today’s call'}</div>)}
        {tab === 'today' && <MoneyTabGuard what="Today"><TodayTab home={home} book={book} day={day} t={cards} today={today} online={online} say={say} /></MoneyTabGuard>}
        {tab === 'money' && <MoneyTabGuard><MoneyTab book={book} actions={actions} say={say} arrival={arrival} clearArrival={clearArrival} /></MoneyTabGuard>}
        {tab === 'you' && <WorksTab home={home} day={day} today={today} say={say} open={setTestSheet} onRecords={() => setTab('records')} />}
        {tab === 'records' && (
          <>
            <YouTab home={home} d={d} actions={actions} openMatches={openMatches} openOwed={() => { book.owedNext.current = true; setTab('money'); }} briefing={briefing} />
            <OlderScreens d={d} open={setTab} />
          </>
        )}
        {tab === 'swipe' && <SwipeTab home={home} d={d} actions={actions} finding={finding} briefing={briefing} say={say} refresh={refresh} onLine={setDeckLine} handle={deck} onWalk={setWalking} />}
        {tab === 'proof' && <ProofTab home={home} d={d} actions={actions} briefing={briefing} />}
      </main>

      {tab === 'money' && <BookFab book={book} scroller={mainRef} />}

      <div className="cp2-dock">
        <nav className="cp2-tabs" aria-label="Sections">
          {TABS.map((t) => (
            // On a screen reached from You, You stays lit: it is where the arrow leads back to.
            <button key={t} className={tab === t || (t === 'you' && back) ? 'active' : ''} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}>{NAV_LABEL[t] ?? LABEL[t]}</button>
          ))}
        </nav>
        <button className="cp2-mic" onClick={openTalk} aria-label="Log or ask anything"><IconMic /></button>
      </div>

      <Sheet open={sheetOpen} onClose={dismissSheets}>
        {sheet && <SheetContent key={sheetKey(sheet)} sheet={sheet} home={home} actions={actions} briefing={briefing} openMoney={openMoney} />}
      </Sheet>
      <Sheet open={!!book.entry} onClose={book.closeEntry}>
        <MoneyTabGuard><BookSheet book={book} /></MoneyTabGuard>
      </Sheet>
      <TestSheets sheet={testSheet} close={closeTest} day={day} today={today} say={say} open={setTestSheet} />
      <Sheet open={talking} onClose={shutTalk}>
        <TalkSheet
          said={said} why={why} voice={voice} book={book} day={day} home={home} d={d} actions={actions}
          onSay={(text) => hear(text, false)} onClose={shutTalk}
          onDebt={({ heard, ...x }) => { closeTalk(); if (!book.book) void book.load(); book.openEntry({ kind: 'owe', start: { ...x, heard } }); }}
          onTest={(what) => { closeTalk(); setTestSheet({ kind: 'start', what }); }}
          onMove={(heard) => { closeTalk(); logMove(heard); }}
          onOther={tell}
        />
      </Sheet>

      {toast && <div className="cp-toast" role="status">{toast}</div>}
    </div>
  );
}

/** Decide and System: off the nav, kept whole. The count is what waits on the person there, which nothing else on these screens says. */
function OlderScreens({ d, open }: { d: Derived; open: (t: Tab2) => void }) {
  return (
    <>
      <div className="cp-section">Older screens</div>
      <section className="cp2-links">
        <button onClick={() => open('swipe')}>
          <span className="main"><b>Decide</b><span>{d.decideNeeds ? `The card pile. ${d.decideNeeds} ${d.decideNeeds === 1 ? 'card waits' : 'cards wait'} on you` : 'The card pile: businesses, calls and posts'}</span></span>
          <IconChevron />
        </button>
        <button onClick={() => open('proof')}>
          <span className="main"><b>System</b><span>Your bets, the crew and what has been proven</span></span>
          <IconChevron />
        </button>
      </section>
    </>
  );
}
