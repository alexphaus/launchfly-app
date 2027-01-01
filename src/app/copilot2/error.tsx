'use client';
// What anybody sees when a page of /copilot2 cannot be made: the database is
// down, or something broke. Said for the person holding the phone — the reason
// is in the server's log, and /api/copilot/health says what is missing.
//
// Its job is mostly what it does not say. The first thing somebody thinks when
// their money app will not open is that the record is gone.
import { useEffect } from 'react';

export default function CopilotError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error('[copilot] page failed', error); }, [error]);
  return (
    <div className="cp-frame">
      <div className="cp2-start" role="alert">
        <h1>Copilot can’t open right now.</h1>
        <p>Nothing you logged is lost. This is usually over in a minute.</p>
        <div className="cp2-acts">
          <button className="cp2-go" onClick={() => retry()}>Try again</button>
        </div>
      </div>
    </div>
  );
}
