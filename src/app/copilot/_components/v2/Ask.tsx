'use client';
// The message, and sending it from their own app. Shared by every card that ends
// in one: nothing is sent from here (invariant 4).
import { useEffect, useRef, useState } from 'react';

/**
 * The message as a bubble that can be typed in, and the ways out of the app
 * with it. `sent` runs when it has left — handed to the app they picked, or
 * copied and then said to be sent — and never on a share sheet closed unused.
 */
export function Ask({ name, to, text, sent, later, laterLabel = 'Not now', dark, say }: {
  name: string;
  /** Who the buttons say it goes to, when that is not the first word of a name: "your landlord". */
  to?: string;
  text: string; sent: () => void; later: () => void; laterLabel?: string; dark?: boolean; say: (m: string) => void;
}) {
  const [msg, setMsg] = useState(text);
  const [copied, setCopied] = useState(false);
  // Known only in the browser: until then the button is the one every browser has.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(typeof navigator.share === 'function'); }, []);
  const first = to ?? name.trim().split(/\s+/)[0];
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
