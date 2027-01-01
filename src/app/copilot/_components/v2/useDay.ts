'use client';
// The day's one-tap answers, on the screen at once and sent behind it
// (lib/copilot/day.ts says what they are).
//
// A tap on "Badly" at 7am on a train has to count. So an answer is drawn the
// moment it is given, by the same fold the server does; one that could not be
// sent waits on the phone and goes when there is a connection. Sending one twice
// is harmless: the last answer for a day is the answer. One the server refuses
// is taken back off the screen and said, never left looking kept (invariant 13).
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyDay, dayWrite, emptyDay, type DayHome } from '@/lib/copilot/day';
import { post } from '../api';
import { local } from './bookLocal';

/** Today on the person's own calendar, kept right while the app stays open past midnight or is drawn from the phone's copy. */
export function useToday(timezone: string | null | undefined, server: string): string {
  const read = useCallback(() => {
    try {
      const t = new Intl.DateTimeFormat('en-CA', { timeZone: timezone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      return /^\d{4}-\d{2}-\d{2}$/.test(t) && t > server ? t : server;
    } catch { return server; } // a zone this phone does not know: the server's today stands
  }, [timezone, server]);
  // The server's on the first draw, as the page's own HTML has it; the phone's a moment after.
  const [today, setToday] = useState(server);
  useEffect(() => {
    const set = () => setToday(read());
    set();
    document.addEventListener('visibilitychange', set);
    const timer = window.setInterval(set, 60_000);
    return () => { document.removeEventListener('visibilitychange', set); window.clearInterval(timer); };
  }, [read]);
  return today;
}

/** Whether the phone says it has a connection. True until it says otherwise. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    set();
    window.addEventListener('online', set);
    window.addEventListener('offline', set);
    return () => { window.removeEventListener('online', set); window.removeEventListener('offline', set); };
  }, []);
  return online;
}

type Body = Record<string, unknown> & { action: string };
const queueKey = (pid: string) => `cp2.day.queue.${pid}`;
function readQueue(pid: string): Body[] {
  try {
    const raw = JSON.parse(local.get(queueKey(pid)) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw as Body[]).filter((b) => b && typeof b.action === 'string') : [];
  } catch { return []; }
}
const writeQueue = (pid: string, q: Body[]) => local.set(queueKey(pid), q.length ? JSON.stringify(q) : null);

/** Fetch throws a TypeError when nothing was reached at all; anything else is the server's answer. */
const unreached = (e: unknown) => e instanceof TypeError;

function fold(day: DayHome, queue: Body[]): DayHome {
  return queue.reduce((d, b) => { const w = dayWrite(b, d); return w.ok ? applyDay(d, w.write) : d; }, day);
}

export function useDay(pid: string, server: DayHome | undefined, today: string, say: (m: string) => void) {
  const [day, setDay] = useState<DayHome>(server ?? emptyDay(today));
  const [waiting, setWaiting] = useState(0);
  const flushing = useRef(false);
  const dayRef = useRef(day);
  dayRef.current = day;

  // The home read again, or the day turned: what it says, with what this phone has not sent yet on top.
  useEffect(() => {
    const q = readQueue(pid);
    setWaiting(q.length);
    setDay(fold({ ...(server ?? emptyDay(today)), today }, q));
  }, [pid, server, today]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (let q = readQueue(pid); q.length; q = readQueue(pid)) {
        try {
          const r = await post<{ day: DayHome }>('/day', q[0]);
          writeQueue(pid, readQueue(pid).slice(1));
          setDay(fold(r.day, readQueue(pid)));
        } catch (e) {
          if (unreached(e)) break;
          // Its turn came and the server said no: it goes, and why is said.
          writeQueue(pid, readQueue(pid).slice(1));
          say(`An answer kept on this phone was not taken: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    } finally {
      flushing.current = false;
      setWaiting(readQueue(pid).length);
    }
  }, [pid, say]);

  useEffect(() => {
    void flush();
    const again = () => { if (document.visibilityState === 'visible' && readQueue(pid).length) void flush(); };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
  }, [flush, pid]);

  /** One answer. True when it is kept — by the server, or by the phone until there is one. */
  const send = useCallback(async (raw: Body): Promise<boolean> => {
    const body: Body = { ...raw, on: raw.on ?? today };
    const was = dayRef.current;
    const w = dayWrite(body, was);
    if (!w.ok) { say(w.error); return false; }
    setDay(applyDay(was, w.write));
    try {
      const r = await post<{ day: DayHome }>('/day', body);
      setDay(fold(r.day, readQueue(pid)));
      return true;
    } catch (e) {
      if (unreached(e) && writeQueue(pid, [...readQueue(pid), body])) {
        setWaiting(readQueue(pid).length);
        say('Kept on this phone. It is sent when you’re back online.');
        return true;
      }
      setDay(was);
      say(unreached(e) ? 'No connection, so that was not kept. Try again in a moment.' : e instanceof Error ? e.message : 'Could not keep that.');
      return false;
    }
  }, [pid, say, today]);

  return { day, send, waiting };
}
export type Day = ReturnType<typeof useDay>;
