// src/app/copilot/_components/CopilotEntry.tsx
// The server entry shared by every shell that renders the copilot. New device ->
// onboarding. Known device -> the app, with data already loaded so there is no
// loading flash. /copilot and /lifeos differ only in the theme their layout
// sets; /copilot2 renders its own layout and first run over the same load, so
// the data and the failure screen are shared from here.
import { currentProfileId } from '@/lib/copilot/session';
import { loadHome } from '@/lib/copilot/store';
import type { HomeData } from '@/lib/copilot/types';
import CopilotApp from './CopilotApp';
import CopilotApp2 from './v2/CopilotApp2';
import Onboarding from './Onboarding';
import StartRun from './v2/StartRun';

export default async function CopilotEntry({ layout = 'two' }: { layout?: 'two' | 'four' }) {
  const pid = await currentProfileId();
  let home: HomeData | null = null;
  if (pid) {
    try {
      home = await loadHome(pid);
    } catch (err) {
      console.error('[copilot] loadHome failed', err);
      // /copilot2 answers this as an error page (copilot2/error.tsx), with an
      // error's status: the offline worker keeps every page that came back fine
      // (public/sw.js), and would have kept this one over the last good one.
      if (layout === 'four') throw err;
      return (
        <div className="cp-frame">
          <div className="cp-setup">
            <h2>Copilot can&apos;t reach its database</h2>
            {/* Whoever opens the app first, then whoever runs it. */}
            <p>Nothing you logged is lost. This is usually over in a minute: <a href="">try again</a>.</p>
            <p>
              Check <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>SUPABASE_SERVICE_KEY</code>, and make sure the
              migration <code>20260903_copilot_foundation.sql</code> has been applied.
            </p>
          </div>
        </div>
      );
    }
  }
  // /copilot2 starts from the money (v2/StartRun.tsx); the older shells from a goal and an offer.
  if (!home) return layout === 'four' ? <StartRun /> : <Onboarding />;
  return layout === 'four' ? <CopilotApp2 initial={home} /> : <CopilotApp initial={home} />;
}
