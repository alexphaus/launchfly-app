// src/lib/copilot/noticed.ts
// "Noticed about you", and mostly the reasons not to say it.
//
// A pattern in a person's days is the most interesting thing this app could
// tell them, and the easiest to make up. Two bad nights and a big grocery run
// is a story, not a finding. So one is shown only when there are enough
// answered mornings on both sides, the difference is big enough to matter, and
// it is bigger than shuffling the same days would usually give. Then it says
// how many days it came from and that it may still be chance, and offers the
// one thing that settles it: a fourteen-day test (day.ts).
//
// Only what the person logged is compared: how they said they slept, what the
// money book says they spent, deep work they logged. A day with nothing logged
// is unknown, not a day of zero, so it is on neither side.
//
// Pure: no DB, no network. copilot-core.test.ts holds it.

import type { Slept } from './day';

/** Days with both things logged, before anything is compared at all. */
export const NOTICED_MIN_DAYS = 14;
/** And on each side: good nights, bad nights. */
export const NOTICED_MIN_SIDE = 5;
/** Smaller than this is true and useless. */
const MIN_RATIO = 1.25;
/** One chance in ten, both ways, by rank. Loose, which is why it says "could be chance" and offers a test. */
const MIN_Z = 1.64;

export interface Noticed {
  key: 'sleep_spend' | 'sleep_focus';
  title: string;
  /** The two bars: after a good night, after a bad one. */
  bars: Array<{ label: string; value: number; said: string }>;
  /** Days it was counted from. */
  days: number;
  /** What to test because of it. */
  test: string;
}

export interface NoticedInput {
  sleep: Record<string, Slept>;
  /** Spent per day in the book's currency, days with something logged only: bills, debts and one-offs are not a mood. */
  spend: Record<string, number>;
  money: (n: number) => string;
  /** Minutes of deep work per day, days with some logged only. */
  focus: Record<string, number>;
  /** Patterns set aside, until a day (day.ts). */
  off: Record<string, string>;
  today: string;
}

/** The strongest pattern worth a card, or null — which is the usual answer. */
export function noticed(i: NoticedInput): Noticed | null {
  const open = (key: string) => !(i.off[key] && i.off[key] > i.today);
  const spend = open('sleep_spend') ? compare(i.sleep, i.spend, i.today) : null;
  if (spend && spend.bad > spend.good) {
    return {
      key: 'sleep_spend', days: spend.days, test: 'In bed by 11',
      title: `You spend about ${i.money(Math.round(spend.bad - spend.good))} more a day after a bad night.`,
      bars: [{ label: 'Slept well', value: spend.good, said: `${i.money(Math.round(spend.good))} a day` }, { label: 'Slept badly', value: spend.bad, said: `${i.money(Math.round(spend.bad))} a day` }],
    };
  }
  const focus = open('sleep_focus') ? compare(i.sleep, i.focus, i.today) : null;
  if (focus && focus.good > focus.bad) {
    return {
      key: 'sleep_focus', days: focus.days, test: 'In bed by 11',
      title: 'You get more deep work done after a good night.',
      bars: [{ label: 'Slept well', value: focus.good, said: hours(focus.good) }, { label: 'Slept badly', value: focus.bad, said: hours(focus.bad) }],
    };
  }
  return null;
}

/** What the card says under the bars. */
export const noticedLine = (n: Noticed) => `From ${n.days} days you logged. It could be chance, so test it: ${n.test.charAt(0).toLowerCase()}${n.test.slice(1)} for two weeks.`;

/** A typical day's figure on each side: the median, which one birthday dinner does not move. "OK" nights are on neither side. */
function compare(sleep: Record<string, Slept>, by: Record<string, number>, today: string): { good: number; bad: number; days: number } | null {
  // Today is not over: its spending is part of a day.
  const days = Object.keys(sleep).filter((on) => on < today && Number.isFinite(by[on]) && by[on] > 0);
  const side = (s: Slept) => days.filter((on) => sleep[on] === s).map((on) => by[on]);
  const good = side('well');
  const bad = side('bad');
  if (days.length < NOTICED_MIN_DAYS || good.length < NOTICED_MIN_SIDE || bad.length < NOTICED_MIN_SIDE) return null;
  const g = median(good);
  const b = median(bad);
  if (Math.max(g, b) < Math.min(g, b) * MIN_RATIO) return null;
  if (Math.abs(rankZ(good, bad)) < MIN_Z) return null;
  return { good: g, bad: b, days: good.length + bad.length };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Mann–Whitney U as a z-score, ties averaged: how far the two sides are apart by order alone, so one huge day cannot make a pattern. */
function rankZ(a: number[], b: number[]): number {
  const all = [...a.map((v) => ({ v, a: true })), ...b.map((v) => ({ v, a: false }))].sort((x, y) => x.v - y.v);
  let sumA = 0;
  for (let i = 0; i < all.length;) {
    let j = i;
    while (j < all.length && all[j].v === all[i].v) j++;
    const rank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (all[k].a) sumA += rank;
    i = j;
  }
  const n = a.length;
  const m = b.length;
  const u = sumA - (n * (n + 1)) / 2;
  return (u - (n * m) / 2) / Math.sqrt((n * m * (n + m + 1)) / 12);
}

function hours(min: number): string {
  const m = Math.round(min);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
