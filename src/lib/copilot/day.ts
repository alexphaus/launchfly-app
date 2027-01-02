// src/lib/copilot/day.ts
// What a person tells the app in one tap: how they slept, whether they did the
// thing they are testing, who they asked for money.
//
// The You screen was numbers the app had and nobody opened. What somebody wants
// to know about themselves is shorter: what works for me, what am I trying,
// what should I stop. Only they can say, and only if saying it costs a tap. So:
// one answer a morning, one thing tested at a time, fourteen days, and a verdict
// that is theirs — the counts are shown beside it and decide nothing.
//
// Stored as copilot_events, like deep work (focus.ts): no migration, nothing
// lost if the shape grows, and never read into a model's prompt. The rows are
// folded here in the order they were written, so correcting an answer is another
// row and the last one stands.
//
// Pure: no DB import. daystore.ts reads and writes; the route validates with this.

import { isIsoDay, shiftDay } from './focus';

export const SLEEP_EVENT = 'sleep_logged';
export const TEST_EVENT = 'day_test';
export const ASKED_EVENT = 'today_asked';
export const NOTICED_OFF_EVENT = 'noticed_off';
export const BILL_ASK_EVENT = 'bill_ask';
export const DAY_EVENTS = [SLEEP_EVENT, TEST_EVENT, ASKED_EVENT, NOTICED_OFF_EVENT, BILL_ASK_EVENT] as const;

export const SLEPT = ['bad', 'ok', 'well'] as const;
export type Slept = (typeof SLEPT)[number];
export const SLEPT_LABEL: Record<Slept, string> = { bad: 'Badly', ok: 'OK', well: 'Well' };

/** Two weeks: long enough for two weekends, short enough that somebody finishes it. */
export const TEST_DAYS = 14;
export const TEST_MAX = 80;
/** How far back an answer can be given: kept on a phone with no signal, or remembered the next morning. Older is a guess. */
export const BACK_DAYS = 3;
/** How long "Not useful" keeps a pattern off Today. */
export const NOTICED_OFF_DAYS = 30;

export type Verdict = 'works' | 'stop' | 'unsure';
export const VERDICT_LABEL: Record<Verdict, string> = { works: 'Works', stop: 'Stop', unsure: 'Can’t tell' };

/** Things to start from, for somebody facing an empty box. Ideas, not anything the app knows about them. */
export const TEST_IDEAS = ['In bed by 11', 'No coffee after 2 pm', '20 minutes’ walk before work', 'Phone in another room at night', 'Hardest job first'];

export interface DayTest {
  id: string;
  what: string;
  /** `testing` until the person says how it went. */
  state: 'testing' | Verdict;
  /** The day it started, or the day it was said for one never tested here. */
  on: string;
  days: number;
  /** Did they do it, by day. A day with no answer is not a "no". */
  checks: Record<string, boolean>;
  ended: string | null;
  /** Put straight on the list: the person knew already. Shown as said, never as tested. */
  said: boolean;
}

export interface AskedFor {
  /** The debt (owed.ts). */
  debt: string;
  name: string;
  on: string;
}

/**
 * A bill somebody was asked to wait for (money/whatif.ts), and what they said.
 * Only the person hears the answer, so it is asked for once and kept: the bill
 * moves on a yes, and next time the card can say how it went.
 */
export interface BillAsk {
  id: string;
  /** What the bill is in the book (money/bills.ts BillSource), so that a yes moves that one. */
  src: { kind: 'row' | 'debt' | 'rhythm'; id: string };
  name: string;
  from: string;
  to: string;
  /** The day it was asked. */
  on: string;
  /** Null until they answer. */
  yes: boolean | null;
}

export interface DayHome {
  today: string;
  /** How they slept the night before each day, last SLEEP_KEPT days. */
  sleep: Record<string, Slept>;
  /** Newest first. */
  tests: DayTest[];
  /** Who was asked for money, latest per debt. */
  asked: AskedFor[];
  /** Bills asked about, newest first. Optional: a page kept on a phone can be from before it. */
  billAsks?: BillAsk[];
  /** Patterns set aside, and until when. */
  off: Record<string, string>;
  /** Why it could not be read, said on the screen; null when it was. */
  unreadable: string | null;
}

export const SLEEP_KEPT = 120;
export interface DayEventRow { id?: number | string; event_type: string; payload: unknown; created_at: string }

export const emptyDay = (today: string, unreadable: string | null = null): DayHome => ({ today, sleep: {}, tests: [], asked: [], billAsks: [], off: {}, unreadable });

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const ID = /^[A-Za-z0-9_-]{6,64}$/;

/** The rows, folded. Any order in: they are put in the order they were written. A row that makes no sense is skipped, never repaired. */
export function dayFromEvents(rows: readonly DayEventRow[], today: string): DayHome {
  const order = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || Number(a.id ?? 0) - Number(b.id ?? 0));
  return foldInto(emptyDay(today), order);
}

/** One more answer on a day already read: what the screen shows while the row is on its way, the same fold the server does. */
export const applyDay = (day: DayHome, w: DayWrite): DayHome => foldInto(day, [w]);

function foldInto(was: DayHome, rows: ReadonlyArray<{ event_type: string; payload: unknown }>): DayHome {
  const { today } = was;
  const sleep = { ...was.sleep };
  const off = { ...was.off };
  // Kept newest first on the day, and folded oldest first.
  const tests = new Map([...was.tests].reverse().map((t) => [t.id, { ...t, checks: { ...t.checks } }]));
  const asked = new Map([...was.asked].reverse().map((a) => [a.debt, a]));
  const bills = new Map([...(was.billAsks ?? [])].reverse().map((a) => [a.id, a]));
  const since = shiftDay(today, -SLEEP_KEPT);
  for (const r of rows) {
    const p = obj(r.payload);
    const on = isIsoDay(p.on) ? p.on : null;
    if (r.event_type === SLEEP_EVENT) {
      if (on && on >= since && on <= shiftDay(today, 1) && SLEPT.includes(p.slept as Slept)) sleep[on] = p.slept as Slept;
    } else if (r.event_type === ASKED_EVENT) {
      const debt = str(p.debt, 64);
      if (on && debt) { asked.delete(debt); asked.set(debt, { debt, name: str(p.name, 80), on }); }
    } else if (r.event_type === NOTICED_OFF_EVENT) {
      const key = str(p.key, 40);
      if (on && key) off[key] = shiftDay(on, NOTICED_OFF_DAYS);
    } else if (r.event_type === TEST_EVENT) {
      foldTest(tests, p, on);
    } else if (r.event_type === BILL_ASK_EVENT) {
      foldBillAsk(bills, p, on);
    }
  }
  return { ...was, sleep, off, tests: [...tests.values()].reverse(), asked: [...asked.values()].reverse(), billAsks: [...bills.values()].reverse() };
}

function foldBillAsk(bills: Map<string, BillAsk>, p: Record<string, unknown>, on: string | null): void {
  const id = str(p.id, 64);
  const had = bills.get(id);
  if (p.do === 'answer') {
    if (had && typeof p.yes === 'boolean') bills.set(id, { ...had, yes: p.yes });
    return;
  }
  const ref = str(p.ref, REF_MAX);
  const name = str(p.name, 80);
  if (p.do !== 'ask' || had || !ID.test(id) || !on || !isBillKind(p.kind) || !ref || !name || !isIsoDay(p.from) || !isIsoDay(p.to)) return;
  // Asked again before they answered: one question is waiting, not two.
  for (const [k, a] of bills) if (a.yes == null && a.src.kind === p.kind && a.src.id === ref) bills.delete(k);
  bills.set(id, { id, src: { kind: p.kind, id: ref }, name, from: p.from, to: p.to, on, yes: null });
}
const isBillKind = (v: unknown): v is BillAsk['src']['kind'] => v === 'row' || v === 'debt' || v === 'rhythm';
/** A rhythm is named by its payee's key, which can be as long as a statement's line. */
const REF_MAX = 200;

function foldTest(tests: Map<string, DayTest>, p: Record<string, unknown>, on: string | null): void {
  const id = str(p.id, 64);
  if (!ID.test(id)) return;
  const had = tests.get(id);
  switch (p.do) {
    case 'start': {
      const what = str(p.what, TEST_MAX);
      if (!had && on && what) tests.set(id, { id, what, state: 'testing', on, days: TEST_DAYS, checks: {}, ended: null, said: false });
      return;
    }
    case 'add': {
      const what = str(p.what, TEST_MAX);
      if (!had && on && what && (p.verdict === 'works' || p.verdict === 'stop')) tests.set(id, { id, what, state: p.verdict, on, days: 0, checks: {}, ended: on, said: true });
      return;
    }
    case 'check':
      if (had && !had.said && on && typeof p.did === 'boolean') had.checks[on] = p.did;
      return;
    case 'end':
      if (had && on && isVerdict(p.verdict)) { had.state = p.verdict; had.ended = on; }
      return;
    case 'remove':
      tests.delete(id);
  }
}

export const isVerdict = (v: unknown): v is Verdict => v === 'works' || v === 'stop' || v === 'unsure';

/* ─── What the route takes ────────────────────────────────────────────────── */

export type DayWrite = { event_type: string; payload: Record<string, unknown> };

/**
 * One tap, checked into the row it becomes, or the sentence saying why not.
 * `now` is the record as it stands, so that two tests are never running at once
 * and a test that is over is not answered for.
 */
export function dayWrite(raw: Record<string, unknown>, now: DayHome): { ok: true; write: DayWrite } | { ok: false; error: string } {
  const { today } = now;
  const no = (error: string) => ({ ok: false as const, error });
  const on = raw.on === undefined ? today : isIsoDay(raw.on) ? raw.on : null;
  if (!on) return no('That is not a day.');
  // A phone just past midnight is a day ahead of the zone on file, and no more than that.
  if (on > shiftDay(today, 1)) return no('That day has not come yet.');
  if (on < shiftDay(today, -BACK_DAYS)) return no('That was too long ago to remember well. Leave it out.');
  const id = str(raw.id, 64);
  const test = now.tests.find((t) => t.id === id);
  const event = (event_type: string, payload: Record<string, unknown>) => ({ ok: true as const, write: { event_type, payload } });

  switch (raw.action) {
    case 'sleep':
      return SLEPT.includes(raw.slept as Slept) ? event(SLEEP_EVENT, { on, slept: raw.slept }) : no('Badly, OK or well?');
    case 'asked': {
      const debt = str(raw.debt, 64);
      return debt ? event(ASKED_EVENT, { on, debt, name: str(raw.name, 80) }) : no('Who did you ask?');
    }
    case 'bill_asked': {
      const ref = str(raw.ref, REF_MAX);
      const name = str(raw.name, 80);
      if (!ID.test(id) || !isBillKind(raw.kind) || !ref || !name) return no('Which bill did you ask about?');
      if (!isIsoDay(raw.from) || !isIsoDay(raw.to) || raw.to <= today) return no('Which day did you ask for?');
      return event(BILL_ASK_EVENT, { do: 'ask', id, on, kind: raw.kind, ref, name, from: raw.from, to: raw.to });
    }
    case 'bill_answer': {
      if (!(now.billAsks ?? []).some((a) => a.id === id)) return no('That question is not open any more.');
      return typeof raw.yes === 'boolean' ? event(BILL_ASK_EVENT, { do: 'answer', id, on, yes: raw.yes }) : no('Yes or no?');
    }
    case 'noticed_off': {
      const key = str(raw.key, 40);
      return key ? event(NOTICED_OFF_EVENT, { on, key }) : no('Which one?');
    }
    case 'test_start': {
      const what = str(raw.what, TEST_MAX);
      if (!what) return no('Say what you want to test.');
      if (!ID.test(id)) return no('That test could not be started. Try again.');
      // Sent twice, after a dropped connection: the same test, not another.
      if (test) return event(TEST_EVENT, { do: 'start', id, what: test.what, on: test.on });
      const running = runningTest(now);
      // Two changes at once, and neither can be told from the other.
      if (running) return no(`You’re still testing “${running.what}”. Finish it first: with two at once you can’t tell which one helped.`);
      return event(TEST_EVENT, { do: 'start', id, what, on });
    }
    case 'test_add': {
      const what = str(raw.what, TEST_MAX);
      if (!what) return no('Say what it is.');
      if (!ID.test(id)) return no('That could not be kept. Try again.');
      if (raw.verdict !== 'works' && raw.verdict !== 'stop') return no('Does it work for you, or is it something to stop?');
      return event(TEST_EVENT, { do: 'add', id, what, on, verdict: raw.verdict });
    }
    case 'test_check': {
      if (!test || test.said) return no('That test is not on your list any more.');
      if (test.state !== 'testing') return no('That test is finished.');
      if (typeof raw.did !== 'boolean') return no('Yes or no?');
      if (on < test.on || on > lastDay(test)) return no('That day is not part of the test.');
      return event(TEST_EVENT, { do: 'check', id, on, did: raw.did });
    }
    case 'test_end':
      if (!test || test.said) return no('That test is not on your list any more.');
      if (!isVerdict(raw.verdict)) return no('Did it work, or is it one to stop?');
      return event(TEST_EVENT, { do: 'end', id, on, verdict: raw.verdict });
    case 'test_remove':
      return test ? event(TEST_EVENT, { do: 'remove', id, on }) : no('That is not on your list any more.');
    default:
      return no('Nothing to keep.');
  }
}

/* ─── Reading a test ──────────────────────────────────────────────────────── */

const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export const runningTest = (d: Pick<DayHome, 'tests'>): DayTest | null => d.tests.find((t) => t.state === 'testing') ?? null;
/** The last day it runs: day 14. */
export const lastDay = (t: Pick<DayTest, 'on' | 'days'>) => shiftDay(t.on, t.days - 1);
/** All fourteen days are behind: time to say how it went. Not on day 14 itself, which is not over. */
export const isOver = (t: DayTest, today: string) => t.state === 'testing' && today > lastDay(t);
/** "Day 5 of 14". */
export const dayOf = (t: DayTest, today: string) => Math.max(1, Math.min(t.days, daysFrom(t.on, today) + 1));

/**
 * The day to ask about: yesterday. "In bed by 11" has not happened yet in the
 * morning, which is when Today is opened, and half a day answered for is a
 * guess. Null on the first day, once answered, or when the test is not running.
 */
export function checkDay(t: DayTest | null, today: string): string | null {
  if (!t || t.state !== 'testing') return null;
  const y = shiftDay(today, -1);
  return y >= t.on && y <= lastDay(t) && t.checks[y] === undefined ? y : null;
}

export interface TestRead { did: number; answered: number; days: number; sleepDuring: SleepTally; sleepBefore: SleepTally }
export interface SleepTally { well: number; of: number }

/** What was counted while it ran: how often they did it, and how they slept beside the two weeks before. */
export function readTest(t: DayTest, d: Pick<DayHome, 'sleep' | 'today'>): TestRead {
  const end = t.ended && t.ended < lastDay(t) ? t.ended : lastDay(t);
  const tally = (from: string, to: string): SleepTally => {
    const days = Object.entries(d.sleep).filter(([on]) => on >= from && on <= to);
    return { well: days.filter(([, s]) => s === 'well').length, of: days.length };
  };
  const answers = Object.entries(t.checks).filter(([on]) => on >= t.on && on <= lastDay(t)).map(([, v]) => v);
  const upTo = t.state === 'testing' && d.today < end ? d.today : end;
  return {
    did: answers.filter(Boolean).length, answered: answers.length, days: daysFrom(t.on, upTo) + 1,
    // The night of a day is answered for the next morning.
    sleepDuring: tally(shiftDay(t.on, 1), shiftDay(upTo, 1)), sleepBefore: tally(shiftDay(t.on, 1 - TEST_DAYS), t.on),
  };
}

/** Mornings answered on each side before the two are put next to each other. */
const SIDE_MIN = 5;
/** The counts, as lines. Sleep only when both sides have enough mornings: three against one is not a comparison. */
export function readLines(r: TestRead): string[] {
  const out = [r.answered ? `You did it on ${r.did} of the ${r.answered} ${r.answered === 1 ? 'day' : 'days'} you answered for.` : 'You have not answered for any day yet.'];
  if (r.sleepDuring.of >= SIDE_MIN && r.sleepBefore.of >= SIDE_MIN) {
    out.push(`You slept well on ${r.sleepDuring.well} of ${r.sleepDuring.of} nights during it, and on ${r.sleepBefore.well} of ${r.sleepBefore.of} in the two weeks before.`);
  }
  return out;
}
