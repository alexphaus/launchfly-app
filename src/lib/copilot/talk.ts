// src/lib/copilot/talk.ts
// What was said to the talk button, and which of a few things it is.
//
// The button takes anything, and five kinds of it have an answer on the spot:
// how you slept, something to test, money owed, a question the app can count,
// and an expense. Each is told by plain rules, in the browser, with no model and
// no wait. Whatever is left goes on to the sort the mic always had (tell.ts).
//
// The order is the point. "Marco owes me 1,200" has an amount in it and is not
// spending; "can I pay rent" has a bill in it and is a question; and "I slept
// badly" is nothing to file as a note.
//
// Pure: no DB, no network. Nothing here keeps anything: a move and a debt are
// shown back first, and keeping them is a tap (money/spoken.ts says why).

import type { Slept } from './day';
import { parseSpoken, type SpokenMove } from './money/spoken';
import { askedOutright, clearlyMoney, isQuestion } from './tell';

export type Talk =
  | { kind: 'sleep'; slept: Slept }
  | { kind: 'test'; what: string }
  | { kind: 'debt'; direction: 'in' | 'out'; name: string; amount: string; currency: string | null }
  | { kind: 'question' }
  | { kind: 'money'; move: SpokenMove }
  | { kind: 'other' };

export interface TalkContext { today: string; categories?: { out: string[]; in: string[] } }

const SLEPT_BADLY = /\b(slept|sleep) (really |so |very |pretty )?(bad|badly|terribly|awful(ly)?|poorly|horribl[ey])\b|\b(didn'?t|did not|couldn'?t|could not|barely|hardly) sleep\b|\bbad (night|sleep)\b|\bno sleep\b/i;
const SLEPT_WELL = /\b(slept|sleep) (really |so |very |pretty )?(well|good|great|like a (baby|log)|amazing(ly)?)\b|\b(good|great) (night'?s? )?sleep\b/i;
const SLEPT_OK = /\b(slept|sleep) (just |kind of |kinda )?(ok|okay|fine|alright|all right|so[- ]so)\b/i;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Test no coffee after 2", "try being in bed by 11 for 14 days": what is tested, without the words around it. */
function testOf(said: string): string | null {
  const m = said.match(/^(?:(?:i (?:want|would like|'?d like) to|i'?ll|let'?s|can we|start)\s+)?(?:test|testing|try|trying|a (?:14|fourteen)[- ]day test (?:of|on|for)|(?:a )?test (?:of|on|for))\s+(.+)$/i);
  if (!m) return null;
  const what = m[1].replace(/\s+for (?:the next )?(?:14|fourteen|two|2) (?:days?|weeks?)\b.*$/i, '').replace(/[.!]+$/, '').trim();
  return what.length >= 3 ? cap(what) : null;
}

/** Somebody by name: letters, and not one of the words that start a sentence about anybody. */
const NOBODY = /^(he|she|they|it|who|nobody|no one|somebody|someone|everyone|everybody|you|we|what|that|this)$/i;
function nameOf(raw: string): string | null {
  const n = raw.replace(/^(and|so|but|hey|oh|my (?:client|friend|brother|sister|boss))\s+/i, '').replace(/\s+(still|already|now|currently|just|also)$/i, '').trim();
  return n && n.length <= 60 && n.split(' ').length <= 4 && /\p{L}/u.test(n) && !NOBODY.test(n) ? n.replace(/(^|\s)\p{Ll}/gu, (x) => x.toUpperCase()) : null;
}

/** "Marco owes me 1,200", "I owe Juan 500 pesos", "I owe 500 to Juan". Without an amount it is not one yet, unless it is plainly a statement with a name. */
function debtOf(said: string, c: TalkContext): Extract<Talk, { kind: 'debt' }> | null {
  const amountIn = (words: string) => {
    const m = parseSpoken(words, { categories: { out: [], in: [] }, today: c.today });
    return { amount: m.amount ?? '', currency: m.currency };
  };
  const theirs = said.match(/^(.+?)\s+(?:owes|owe|owed)\s+me\b\s*(.*)$/i);
  if (theirs) {
    const name = nameOf(theirs[1]);
    return name ? { kind: 'debt', direction: 'in', name, ...amountIn(theirs[2]) } : null;
  }
  const mine = said.match(/^i (?:still )?owe\s+(.+)$/i);
  if (!mine) return null;
  // The amount first, then "to" whom; or the name, up to the first figure.
  const to = mine[1].match(/^(.*\d.*?)\s+to\s+(.+)$/i);
  const first = mine[1].match(/^([^\d₱$€£]+?)\s*(?=[\d₱$€£]|$)(.*)$/);
  const name = nameOf(to ? to[2] : first?.[1] ?? '');
  return name ? { kind: 'debt', direction: 'out', name, ...amountIn(to ? to[1] : first?.[2] ?? '') } : null;
}

export function talkOf(heard: string, c: TalkContext): Talk {
  const said = heard.trim().replace(/\s+/g, ' ');
  if (!said) return { kind: 'other' };
  const asks = isQuestion(said);
  if (!asks) {
    if (SLEPT_BADLY.test(said)) return { kind: 'sleep', slept: 'bad' };
    if (SLEPT_OK.test(said)) return { kind: 'sleep', slept: 'ok' };
    if (SLEPT_WELL.test(said)) return { kind: 'sleep', slept: 'well' };
    const debt = debtOf(said, c);
    if (debt) return debt;
  }
  if (askedOutright(said)) return { kind: 'question' };
  if (!asks) {
    const what = testOf(said);
    if (what) return { kind: 'test', what };
  }
  if (clearlyMoney(said, c.today, c.categories)) return { kind: 'money', move: parseSpoken(said, { categories: c.categories ?? { out: [], in: [] }, today: c.today }) };
  return { kind: 'other' };
}

/** Things to say, for somebody looking at an open mic. Questions can be tapped; the rest are only ever examples, since tapping one would log it. */
export const TALK_SAY = ['Coffee 115', 'Marco owes me 1,200', 'I slept badly', 'Test no coffee after 2'];
