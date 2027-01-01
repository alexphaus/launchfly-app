// src/lib/copilot/store.ts
// Data access for the copilot vertical. Every function takes a profileId that
// has already been authenticated by the session cookie.

import { getProfile, logEvent, setActionStatus, touchProfile } from './base';
import { NO_REPLY_AFTER_DAYS, SENT_TEXT_MAX, selectReplies, selectSentExamples, settledTally, trimMessage, type PackReply, type PackSentExample } from './conversations';
import { addDays, copilotDb, describeDbError, todayIso } from './db';
import { horizonFor } from './due';
import { FOCUS_EVENT, focusFromEvents, type FocusInput } from './focus';
import { LAB_BET, LAB_COUNT, LAB_EVENTS, LAB_IDEAS, LAB_IDEAS_ASKED, LAB_IDEAS_FAILED, LAB_PLAN_RUN, LAB_SHELF, LAB_SHELF_GONE, LAB_TALK, PLAN_WHY_MAX, dayIn, experimentVerdicts, ideaRunsOf, labHome, planRunsOf, type IdeaRunRow, type LabEventRow, type PlanKind, type PlanRun, type PlanRunState } from './lab';
import type { LinkKey } from './business';
import { ASSET_EVENTS, ASSET_VERSION, OFFER_ASSET, assetsHome, offerBody, offerFields, sameOffer, type AssetEventRow, type Maker } from './assets';
import { RECENT_DAYS, type AnsweredMove, type RecentLedger, type RecentOutcome } from './review';
import { DECISION_RESPONSES, VERIFY_AFTER_DAYS, decisionReview, metricValue, snapshotOf, type Change, type Decision, type DecisionDraft, type DecisionMetric, type DecisionResponse, type DecisionSnapshot, type DontDraft } from './decision';
import { diagnose, growthEdge, segmentOf, type DiagnoseInput } from './diagnose';
import { randomBytes } from 'node:crypto';
import { restartsOf } from './business';
import { MCP_PROPOSAL, MCP_PROPOSAL_END, PROPOSAL_EVENTS, openProposals, type ProposalEventRow, type ProposalOutcome, type Proposal } from './proposals';
import { SIGNAL_EVENTS, SIGNAL_IN, SIGNAL_LINK, SIGNALS_KEPT, signalCounts, signalsFromEvents, type SignalDraft, type SignalEventRow, type SignalHome } from './signal';
import { erasFor, foundForOld, pivotLeft, type PivotLeft } from './era';
import { VOICE_EVENTS, voicesFromEvents, type VoiceEventRow, type VoicesHome } from './voices';
import { PAGE_HIT_EVENTS, PAGE_HITS_KEPT, PAGE_STATE_EVENTS, lastAskOf, livePageOf, pageHitsOf, type PageEventRow, type PageHome } from './livepage';
import { pageCode, pageUrl } from './pagekey';
import { pageKey } from './session';
import { cancelOpenDrafts, channelsConfigured, countOpenDrafts, executionsForActions, latestExecutionByOpportunity, loadSendQueue, regenerateOpeners } from './execution';
import { SELLS_MAX, isFoundBy, offerChangedMaterially, offerIsEmpty } from './offer';
import { availableJobs } from './jobs';
import { moveKeepRate, orderMoves, type KeepRates, type MoveAnswerEvent } from './moves';
import { stageOf } from './pipeline';
import { belowBar, isSearchableSegment } from './matches';
import { huntYield, type Hunt, type HuntPlanItem, type HuntYield } from './hunts';
import { exaConfigured } from './watch/exa';
import { inMotion } from './motion';
import { captureAsk, openedAwaitingAnswer, repliesAwaitingOutcome } from './capture';
import { forecast } from './obligations';
import { sourceYield, type SourceYield, type WatchMoveRow } from './watch/yield';
import {
  BODY_MAX, EVIDENCE_MAX, MAX_PER_SECTION, STAND_DOWN_KEY, standingRefusals, workingProgress,
  type ObservedWrite, type WorkingEntry, type WorkingSection, type WorkingStatus,
} from './working';
import {
  MAX_ACTIVE_COMMISSIONS, MAX_BUDGET_MINUTES, MIN_BUDGET_MINUTES, OBJECTIVE_MAX, SUMMARY_MAX, WHY_MAX,
  commissionIdFromMove, commissionLine, lapsedOn, nextStatus, reportOf, roomForProject, roomToStart, takesASlot,
  type Authority, type Commission, type CommissionEvent, type CommissionResult,
  type CommissionStatus, type CommissionStep,
} from './commission';
import type { CommissionThread } from './types';
import { registry } from './hands';
import { guardPlan } from './contract';
import { threadWorkOf } from './threadwork';
import { compareLine, recordsOf, workerCards } from './workers';
import { sentBackIds } from './worklog';
import { loadAccounts, loadRepeats, loadWork, loadWorth } from './workstore';
import type { SentMessage } from './silence';
import type { OpenedDraft, UnresolvedReply } from './capture';
import type { Obligation, ObligationDirection, ObligationStatus } from './obligations';
import { canTriage, oldestWaitDays, orderTriage, queueIsBacked, segmentKeepRate, type TriageCard, type TriageEvent } from './triage';
import type { JobsRunSummary, Move, WatchSource } from './types';
import type { MoveKind } from './moves';
import { lastOutcomeByOpportunity, loadMetrics, outcomeStatsByType, recordOutcome } from './outcomes';
import { computeRunwayMonths, salesCurrency } from './metrics';
import { WORTH_NOTE_MAX, worthSentence, type WorthKind } from './worth';
import { PROPOSAL_BUDGET_MINUTES } from './propose';
import { hasSubscription, vapidPublicKey } from './push';
import { billingConfigured, effectivePlan, isPlanKey, remaining } from './plans';
import { computeOutcomeAffinity, rankOpportunities, selectPlan } from './ranking';
import { getUsage, periodKey } from './usage';
import { NIGHTLY_COLUMNS, nightlyFromRow, type NightlyOutput, type NightlyRun, type NightlyStep } from './nightly';
import { resolveLlmConfig, resolvePlanConfig } from './agent/llm';
import { ROADMAP_COLUMNS, ROADMAP_MARK_EVENT, ROADMAP_RUN_KIND, markFromEvent, roadmapRunFromRow, type RoadmapMark, type RoadmapRun } from './roadmap';
import { EXPERIMENT_EVENT, experimentMarkFromEvent, type ExperimentMark } from './experiment';
import { bookBalanceNow, loadMoneyRows, moneyGoals, pendingRepeats, ratesFor, refreshFinance, writeSettledFinance } from './money/store';
import { burnFromRows, financeFromRead, financeFromTyped, moneyHome, statementAt } from './money/ledger';
import { NO_RATES, latestRate, mainCurrency, toCode } from './money/fx';
import { moneyLasts, type Lasts } from './money/lasts';
import { displayName } from './money/statement';
import { loadOwed } from './money/owedstore';
import { noticedFrom, readDay } from './daystore';
import { resolveStatementConfig } from './money/extract';

export { getProfile, logEvent, setActionStatus, touchProfile };
import {
  SOURCE_KEYS,
  type Action, type Capacity, type ContextItem, type ContextSource, type EventRow, type Finance, type Goal,
  type FoundBy, type HomeData, type Insight, type Offer, type Opportunity, type OpportunityType, type PipelineRow, type Profile, type SendMode, type SourceKey,
} from './types';

export async function addContextItem(profileId: string, item: { source: string; kind?: string; content: string; data?: Record<string, unknown>; weight?: number }) {
  const { data, error } = await copilotDb()
    .from('copilot_context_items')
    .insert({ profile_id: profileId, source: item.source, kind: item.kind ?? 'fact', content: item.content, data: item.data ?? {}, weight: item.weight ?? 1 })
    .select('*')
    .single();
  if (error) throw error;
  return data as ContextItem;
}

export async function recentEvents(profileId: string, days = 90, limit = 500): Promise<EventRow[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data } = await copilotDb()
    .from('copilot_events')
    .select('event_type, payload, created_at')
    .eq('profile_id', profileId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data as EventRow[]) ?? [];
}

export async function typeAffinityFor(profileId: string): Promise<Record<OpportunityType, number>> {
  const [events, stats] = await Promise.all([recentEvents(profileId), outcomeStatsByType(profileId)]);
  return computeOutcomeAffinity(events, stats.sentByType, stats.outcomesByType);
}

export async function ensureSources(profileId: string): Promise<ContextSource[]> {
  const db = copilotDb();
  const { data } = await db.from('copilot_context_sources').select('source_key, status, last_synced_at').eq('profile_id', profileId);
  const have = new Set((data ?? []).map((r: { source_key: string }) => r.source_key));
  const missing = SOURCE_KEYS.filter((k) => !have.has(k));
  if (missing.length) {
    await db.from('copilot_context_sources').insert(missing.map((k) => ({ profile_id: profileId, source_key: k })));
  }
  const all: ContextSource[] = [
    ...((data ?? []) as ContextSource[]),
    ...missing.map((k) => ({ source_key: k, status: 'not_connected', last_synced_at: null }) as ContextSource),
  ];
  return SOURCE_KEYS.map((k) => all.find((s) => s.source_key === k)!) as ContextSource[];
}

/**
 * Rows for the diagnosis: every opportunity (not just open ones), every
 * execution and every outcome. The funnel is meaningless if acted-on rows are
 * filtered out of the top of it. Shared by the home read and the brief.
 */
export async function loadDiagnosisRows(profileId: string): Promise<Pick<DiagnoseInput, 'opportunities' | 'executions' | 'outcomes'>> {
  const db = copilotDb();
  const [opportunities, executions, outcomes] = await Promise.all([
    db.from('copilot_opportunities').select('id, status, source, source_kind, data, reason, title, created_at').eq('profile_id', profileId).then((r) => (r.data ?? []) as DiagnoseInput['opportunities']),
    db.from('copilot_executions').select('approval_state, channel, opportunity_id, sent_at').eq('profile_id', profileId).then((r) => (r.data ?? []) as DiagnoseInput['executions']),
    // `amount` so Work can tell a sale at the person's price from a one-dollar test (business.ts).
    db.from('copilot_outcomes').select('kind, opportunity_id, occurred_at, amount, note').eq('profile_id', profileId).then((r) => (r.data ?? []) as DiagnoseInput['outcomes']),
  ]);
  return { opportunities, executions, outcomes };
}

/**
 * The unjudged pile, ordered by what this user actually keeps.
 *
 * Reads the swipe history rather than inferring from status: a dismissed
 * opportunity could have been dismissed from anywhere, and only the triage
 * event knows it was this decision.
 */
export async function loadTriage(
  profileId: string,
  rows: PipelineRow[],
  watched: Move[] = [],
): Promise<TriageCard[]> {
  const unjudged = rows.filter((r) => r.stage === 'not_drafted');
  if (!unjudged.length && !watched.length) return [];

  const { data } = await copilotDb()
    .from('copilot_events')
    .select('event_type, payload')
    .eq('profile_id', profileId).eq('event_type', 'triage_answered')
    .order('created_at', { ascending: false })
    .limit(400);

  const fromOpportunities: TriageCard[] = unjudged.map(({ opportunity: o }) => ({
    id: o.id,
    source: 'opportunity' as const,
    title: o.title,
    segment: segmentOf({ id: o.id, status: o.status, source: o.source, source_kind: o.source_kind, data: o.data, reason: o.reason, title: o.title }, []),
    reason: o.reason ?? '',
    score: o.score ?? 0,
    contact: { whatsapp: !!o.contact?.whatsapp, email: !!o.contact?.email },
    url: o.url ?? null,
    created_at: o.created_at,
  }));

  // Approach-shaped finds from watched feeds. They are candidates, not finished
  // work: a gig post is something you might reply to, which is the same shape of
  // judgement as "is this business worth messaging" and belongs in the same
  // deck. Everything else the watcher finds — a tutorial, a price, a competitive
  // read — stays in Moves, because "yes" there does not mean "approach them".
  const fromWatch: TriageCard[] = watched.map((m) => ({
    id: m.id,
    source: 'move' as const,
    title: m.headline,
    // The segment is the kind, so the keep-rate learns "they keep earn, they bin
    // meet" in the same tally that learns which business segments survive.
    segment: m.kind,
    reason: m.why[0] ?? '',
    // No deterministic score exists for these; the judge already ranked them by
    // choosing them at all. Neutral, so ordering falls to the learned rate.
    score: 0,
    contact: { whatsapp: false, email: false },
    url: m.artifact?.href ?? null,
    created_at: m.created_at,
  }));

  const cards = [...fromOpportunities, ...fromWatch].filter(canTriage);
  return orderTriage(cards, segmentKeepRate((data ?? []) as TriageEvent[]));
}

/** Which Move kinds are a question about approaching somebody. See loadTriage. */
export const APPROACH_KINDS: MoveKind[] = ['earn', 'meet'];

/**
 * Split the watcher's open Moves into the ones the deck should ask about and the
 * ones the Moves list should render. Pure split, one source of truth, so nothing
 * can appear in both places — which was the entire risk of widening the deck.
 */
export function splitApproachMoves(moves: Move[]): { deck: Move[]; list: Move[] } {
  const deck: Move[] = [];
  const list: Move[] = [];
  for (const m of moves) {
    // Only from a watched feed: a send_queue earn is finished work with a draft
    // attached, and asking "worth approaching?" about a message already written
    // for a business already chosen is a question nobody needs.
    (m.job === 'watch' && APPROACH_KINDS.includes(m.kind) && m.artifact?.href ? deck : list).push(m);
  }
  return { deck, list };
}

/**
 * Finished work waiting on a yes or no. Open only — a Move that was done or
 * dismissed stays in the table as the record and leaves the screen, the same
 * way an answered decision does.
 *
 * Degrades to an empty list when the table is not there yet: this ships before
 * its migration is applied by hand, and an empty Moves section is a far better
 * failure than a blank Today.
 */
const MOVE_COLS = 'id, job, kind, headline, why, artifact, cost_label, status, created_at';
const MOVE_COLS_V2 = `${MOVE_COLS}, stake`;

export async function loadMoves(profileId: string, limit = 8): Promise<{ moves: Move[]; tableMissing: boolean }> {
  const read = (cols: string) => copilotDb()
    .from('copilot_moves')
    .select(cols)
    .eq('profile_id', profileId).eq('status', 'open')
    .order('created_at', { ascending: false })
    // Read wider than the screen, then let orderMoves pick: cutting to `limit`
    // in SQL would drop an earn written on Monday in favour of a learn written
    // last night, before anything had a chance to rank them.
    .limit(limit * 4);
  let { data, error } = await read(MOVE_COLS_V2);
  // `stake` ships in a migration this code does not wait for; without it a Move
  // still renders and still ranks, on its kind prior alone.
  if (error) ({ data, error } = await read(MOVE_COLS));
  // Still degrades to an empty list rather than a blank Today — but says so,
  // because the first build swallowed this and an unapplied migration was
  // indistinguishable from a quiet day.
  if (error) return { moves: [], tableMissing: true };
  return { moves: orderMoves((data ?? []) as unknown as Move[], limit), tableMissing: false };
}

/**
 * How many open Moves this job has, exactly.
 *
 * loadMoves is a SCREEN read: orderMoves slices it to eight, which is right for
 * rendering and wrong for counting. proposeJob's "one open proposal at a time"
 * gate was built on it and therefore leaked precisely when it mattered — on a
 * busy morning a proposal ranked below the cut read as none, and the app wrote a
 * second one. `head: true` so this costs a count and never carries the rows.
 */
export async function countOpenMoves(profileId: string, job: string): Promise<number> {
  const { count, error } = await copilotDb().from('copilot_moves')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId).eq('job', job).eq('status', 'open');
  // An unreadable count must not read as zero: that is the answer that lets a
  // second proposal through, which is the bug this function exists to close.
  if (error) throw new Error(`could not count open ${job} moves`);
  return count ?? 0;
}

/**
 * One Move by id, for the case where the promoted call is not in the screen's
 * top slice. Rare — the winner is usually near the top of orderMoves too — but a
 * Call rendering without its artifact is the exact failure this whole change is
 * meant to end.
 */
export async function loadMoveById(profileId: string, id: string): Promise<Move | null> {
  const read = (cols: string) => copilotDb().from('copilot_moves').select(cols)
    .eq('profile_id', profileId).eq('id', id).maybeSingle();
  let { data, error } = await read(MOVE_COLS_V2);
  if (error) ({ data, error } = await read(MOVE_COLS));
  return error || !data ? null : (data as unknown as Move);
}

/**
 * Turn a proposed Move into a live mandate. One tap.
 *
 * ON THE DRAFT STATE, which createCommission otherwise guarantees. A commission
 * is always written as a draft because "the approve button is the entire point
 * of this layer, and a commission that begins approved has quietly removed it".
 * That rule is about CONSENT, not about ceremony: the draft exists so nobody can
 * approve a mandate they have not read.
 *
 * On a proposal card they have read it. The objective, the reasons, every plan
 * step, the authority and the budget are all on screen, and the button under
 * them says what it does. The card IS the approval screen, and approved_at
 * still records the moment of their tap — so the one question that matters
 * later, what was this app allowed to do and when, is answered exactly as
 * before. What must never happen is a proposal ARRIVING active, and it cannot:
 * this runs behind a POST from a button.
 *
 * `read` only, and never higher. Authority is the one thing the card cannot
 * meaningfully ask about in a single tap, so the tap buys the ring that touches
 * nothing outside — invariant 4 and invariant 11 both untouched. Widening it
 * means opening the mandate and saying so deliberately, which is where that
 * decision belongs.
 */
export async function handOverMove(profileId: string, moveId: string): Promise<{ commission: Commission | null }> {
  // By id, never out of the screen's top slice. A proposal that placed rather
  // than won sits below orderMoves' cut on a busy morning, and a hand-over
  // button that works on some cards and not others is worse than none.
  const move = await loadMoveById(profileId, moveId);
  if (!move || move.status !== 'open') throw new Error('That one is no longer open.');
  const steps = move.artifact?.kind === 'plan' ? move.artifact.steps ?? [] : [];
  if (!steps.length) throw new Error('That one has no plan to hand over.');

  // Already handed over. The button is disabled while the request is in flight,
  // which is not the same as once: a tap that times out on a phone and is tapped
  // again writes the mandate twice, and two identical mandates eat two of the
  // three slots somebody is allowed. The Move is only marked done at the end —
  // deliberately, so a failure cannot lose it — so this is what makes the whole
  // thing idempotent in between.
  const live = (await loadCommissions(profileId)).find(
    (c) => c.status !== 'done' && c.status !== 'stopped' && c.objective === move.headline.slice(0, OBJECTIVE_MAX),
  );
  if (live) {
    await setMoveStatus(profileId, moveId, 'done');
    return { commission: live };
  }

  // The same rule the proposal's `why` argued from: the top-priority active
  // goal. Re-read here rather than carried on the Move, so a mandate written
  // today attaches to the goal that is actually current — and the one case where
  // those differ, somebody having re-prioritised overnight, is one where the new
  // goal is the right answer.
  const { data: goalRow } = await copilotDb().from('copilot_goals')
    .select('id').eq('profile_id', profileId).eq('status', 'active').order('priority').limit(1).maybeSingle();

  const commission = await createCommission(profileId, {
    objective: move.headline,
    why: move.why[0] ?? null,
    goal_id: (goalRow as { id?: string } | null)?.id ?? null,
    authority: 'read',
    budget_minutes: PROPOSAL_BUDGET_MINUTES,
    plan: steps.map((d, i) => ({ n: i + 1, do: d, state: 'todo' as const })),
  });
  if (!commission) throw new Error('Could not write that mandate.');

  // Approved by the tap that created it — see the note above. If this half
  // fails the mandate is still there as a draft with its plan intact, and the
  // commission sheet's own Approve button finishes the job, so the work is
  // never lost between the two writes.
  const approved = await approveCommission(profileId, commission.id);

  // The Move is answered either way. Leaving it open would put a card offering
  // to hand over work that has already been handed over at the top of tomorrow.
  await setMoveStatus(profileId, moveId, 'done');
  await logEvent(profileId, 'move_handed_over', { move_id: moveId, commission_id: commission.id, approved: !!approved });
  return { commission: approved ?? commission };
}

/**
 * Hand a step of the plan to the connected agent, in one tap, and start it.
 *
 * The step used to write a draft with no goal and no plan (PathPlan's StepItem
 * called createCommission with a title), which then waited to be found on Work,
 * read and approved there, and then waited again for 21:00. So work the plan
 * had already judged a machine could do sat untouched for a day unless somebody
 * went looking for it.
 *
 * Now the tap is the approval, as it is on a proposal card (handOverMove): the
 * step, the milestone it serves and what the agent may do are all on screen
 * when it is tapped, and `approved_at` records the moment. Authority is `read`
 * — make and find things, never contact anyone or spend (invariants 4 and 11).
 * If approving fails the draft stays, and Work's own Approve finishes it.
 */
export async function handOverStep(profileId: string, input: { objective: string; why: string | null; goalId: string | null; steps: string[] }): Promise<{ commission: Commission; started: boolean }> {
  const objective = input.objective.slice(0, OBJECTIVE_MAX);
  // A second tap — a phone that timed out and was tapped again — gets the first.
  const live = (await loadCommissions(profileId)).find((c) => c.status !== 'done' && c.status !== 'stopped' && c.objective === objective);
  if (live) return { commission: live, started: live.status === 'active' };
  const commission = await createCommission(profileId, {
    objective,
    why: input.why,
    goal_id: input.goalId,
    authority: 'read',
    budget_minutes: PROPOSAL_BUDGET_MINUTES,
    plan: input.steps.map((d, i) => ({ n: i + 1, do: d, state: 'todo' as const })),
  });
  if (!commission) throw new Error('Could not hand that over.');
  const approved = await approveCommission(profileId, commission.id);
  await logEvent(profileId, 'step_handed_over', { commission_id: commission.id, approved: !!approved });
  return { commission: approved ?? commission, started: !!approved };
}

export async function setMoveStatus(profileId: string, id: string, status: 'done' | 'dismissed'): Promise<void> {
  // Read job and kind back so the event can be learned from. The first version
  // logged only the id and the status, which made move_answered a write nothing
  // could ever read — see moveKeepRate. An id alone cannot tell you that this
  // person follows through on earn and bins learn every time.
  const { data } = await copilotDb().from('copilot_moves')
    .update({ status, acted_at: new Date().toISOString() })
    .eq('id', id).eq('profile_id', profileId)
    .select('job, kind, external_id').maybeSingle();
  const row = (data ?? {}) as { job?: string; kind?: string; external_id?: string };
  await logEvent(profileId, 'move_answered', { move_id: id, status, job: row.job ?? null, kind: row.kind ?? null });

  // Marking a commission's blocking question done IS the user answering it, and
  // it is the answer the mandate has been waiting on. Without this the deck's
  // card and the sheet's button are two separate acts for one decision, and the
  // obvious one — answering the Move the app put in front of you — does nothing.
  // Only on 'done': dismissing the card is not an answer.
  if (status === 'done' && row.job === 'commission') {
    const commissionId = commissionIdFromMove(row.external_id);
    // Not while a call through the person's own account waits for its OK: that
    // is answered on the job, where the message is written out, and clearing the
    // job here would leave the agent's session waiting on an OK nobody can give.
    const calls = commissionId ? (await loadWork(profileId, [commissionId])).log.asks.get(commissionId)?.length ?? 0 : 0;
    if (commissionId && !calls) await unblockCommission(profileId, commissionId).catch(() => {});
  }
}

/**
 * Answered Moves, for the keep-rate. Read wide and recent: the rate is about
 * what this person does lately, and a year-old dismissal of a job they no longer
 * have should not still be shaping tonight's picks.
 */
export async function loadMoveAnswers(profileId: string, limit = 200): Promise<MoveAnswerEvent[]> {
  const { data, error } = await copilotDb()
    .from('copilot_events')
    .select('event_type, payload')
    .eq('profile_id', profileId).eq('event_type', 'move_answered')
    .order('created_at', { ascending: false }).limit(limit);
  // No events table reachable is the same as no history: no opinion, not a
  // wrong one. The judge simply gets a brief without the line.
  return error ? [] : ((data ?? []) as MoveAnswerEvent[]);
}

/**
 * What the user's own matches have in common, read straight off their listings.
 *
 * Narrower than loadDiagnosisRows on purpose: openings only ever look at sourced
 * rows, and only need the columns openingsOf/segmentOf read. Capped because the
 * pack build is on the brief's critical path — newest first, so the latest
 * trend is always whole and only the far tail of the all-time count is lost.
 */
const MAX_OPENING_ROWS = 500;

export async function loadOpeningRows(profileId: string): Promise<DiagnoseInput['opportunities']> {
  const { data } = await copilotDb()
    .from('copilot_opportunities')
    .select('id, status, source, source_kind, data, reason, title, created_at')
    .eq('profile_id', profileId)
    .eq('source_kind', 'sourced')
    .order('created_at', { ascending: false })
    .limit(MAX_OPENING_ROWS);
  return (data ?? []) as DiagnoseInput['opportunities'];
}

/**
 * The two halves of a conversation: what this person sent, and what came back
 * in the other person's own words. Both were already in the database and
 * neither had ever reached the agent.
 */
export async function loadConversations(profileId: string, now = new Date()): Promise<{ replies: PackReply[]; sent: PackSentExample[]; tally: { sends: number; answered: number } }> {
  const db = copilotDb();
  // Read wider than the pack carries: selectReplies drops rows with no body
  // (every reply matched before the body was captured), and selectSentExamples
  // needs enough history to find three that have actually been ignored.
  const [replyRows, sentRows] = await Promise.all([
    db.from('copilot_outcomes').select('note, occurred_at, opportunity_id')
      .eq('profile_id', profileId).eq('kind', 'reply')
      .order('occurred_at', { ascending: false }).limit(40)
      .then((r) => (r.data ?? []) as Array<{ note: string | null; occurred_at: string; opportunity_id: string | null }>),
    db.from('copilot_executions').select('id, body, sent_at')
      .eq('profile_id', profileId).eq('approval_state', 'sent')
      .order('sent_at', { ascending: false }).limit(60)
      .then((r) => (r.data ?? []) as Array<{ id: string; body: string | null; sent_at: string | null }>),
  ]);

  // Name the business that replied, so a reply reads as coming from someone
  // rather than from nowhere. And ask directly which of THESE openers were
  // answered: deriving that from the reply window above would mislabel an
  // opener whose reply fell outside it, teaching the model that a message
  // which worked did not.
  const oppIds = [...new Set(replyRows.map((r) => r.opportunity_id).filter((id): id is string => !!id))];
  const execIds = sentRows.map((r) => r.id);
  const [titles, repliedExecutionIds] = await Promise.all([
    (async () => {
      const map = new Map<string, string>();
      if (!oppIds.length) return map;
      const { data } = await db.from('copilot_opportunities').select('id, title').in('id', oppIds);
      for (const o of (data ?? []) as Array<{ id: string; title: string }>) map.set(o.id, o.title);
      return map;
    })(),
    (async () => {
      if (!execIds.length) return new Set<string>();
      const { data } = await db.from('copilot_outcomes').select('execution_id')
        .eq('profile_id', profileId).eq('kind', 'reply').in('execution_id', execIds);
      return new Set(((data ?? []) as Array<{ execution_id: string | null }>).map((r) => r.execution_id).filter((id): id is string => !!id));
    })(),
  ]);

  return {
    replies: selectReplies(replyRows.map((r) => ({ note: r.note, occurred_at: r.occurred_at, business: r.opportunity_id ? titles.get(r.opportunity_id) ?? null : null }))),
    sent: selectSentExamples(sentRows, repliedExecutionIds, { now }),
    tally: settledTally(sentRows, repliedExecutionIds, now),
  };
}

/**
 * Newest insight of one kind. If the `kind` column is not there yet (migration
 * 20260908 not applied), fall back to the unfiltered newest row for 'daily' so
 * Today never shows "No brief yet" because of deploy order.
 */
async function latestInsight(profileId: string, kind: 'daily' | 'weekly'): Promise<Insight | null> {
  const db = copilotDb();
  const q = () => db.from('copilot_insights').select('id, for_date, eyebrow, body, reasoning, kind').eq('profile_id', profileId).order('for_date', { ascending: false }).order('created_at', { ascending: false }).limit(1);
  const r = await q().eq('kind', kind).maybeSingle();
  if (!r.error) return (r.data as Insight | null) ?? null;
  // 'weekly' is only ever asked for by callers older than the cut; the read that
  // wrote those rows is gone, so there is nothing current to return.
  if (kind === 'weekly') return null;
  const fallback = await db.from('copilot_insights').select('id, for_date, eyebrow, body, reasoning').eq('profile_id', profileId).order('for_date', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return (fallback.data as Insight | null) ?? null;
}

// ---------------------------------------------------------------------------
// Decisions: the calls this app made, and how they landed
// ---------------------------------------------------------------------------
// The one table a frontier model cannot reconstruct for a user. Everything here
// is read-mostly; the sweep that grades old calls lives in daily.ts.

const DECISION_COLS = 'id, for_date, headline, because, instead_of, confidence, missing, topic, dont_title, dont_why, changed, snapshot, response, verify_metric, verify_baseline, verify_after, verified_at';
/** With the promoted-Move link. Arrives in 20260911_copilot_arbitration.sql, so
 *  every read and write of it falls back to DECISION_COLS on an unmigrated
 *  database rather than losing the call entirely. */
const DECISION_COLS_V2 = `${DECISION_COLS}, source_move_id`;

interface DecisionRow {
  id: string; for_date: string; headline: string; because: unknown; instead_of: string | null;
  confidence: string; missing: string | null; topic: string | null;
  dont_title: string | null; dont_why: string | null; changed: unknown; snapshot: unknown;
  response: string; verify_metric: string | null; verify_baseline: number | string | null;
  verify_after: number | string | null; verified_at: string | null;
  source_move_id?: string | null;
}

const asNum = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : 0);

function toDecision(r: DecisionRow): Decision {
  return {
    id: r.id,
    for_date: r.for_date,
    headline: r.headline,
    because: Array.isArray(r.because) ? (r.because as unknown[]).filter((b): b is string => typeof b === 'string') : [],
    instead_of: r.instead_of,
    source_move_id: r.source_move_id ?? null,
    confidence: r.confidence === 'low' ? 'low' : 'high',
    missing: r.missing,
    topic: r.topic,
    dont: r.dont_title ? { title: r.dont_title, why: r.dont_why ?? '' } : null,
    changed: Array.isArray(r.changed) ? (r.changed as Change[]) : [],
    response: (DECISION_RESPONSES as readonly string[]).includes(r.response) ? (r.response as DecisionResponse) : 'pending',
    verify: {
      metric: (r.verify_metric ?? 'none') as DecisionMetric,
      baseline: asNum(r.verify_baseline),
      // Postgres numerics arrive as strings; an unverified call must stay null
      // rather than silently grading itself as "moved by 0".
      after: r.verify_after == null ? null : asNum(r.verify_after),
      verifiedAt: r.verified_at,
    },
  };
}

/** Newest first. Powers today's card and the record on Signals from one read. */
export async function loadDecisions(profileId: string, limit = 10): Promise<Decision[]> {
  const read = (cols: string) => copilotDb()
    .from('copilot_decisions').select(cols)
    .eq('profile_id', profileId).order('for_date', { ascending: false }).limit(limit);
  let { data, error } = await read(DECISION_COLS_V2);
  // source_move_id ships in a migration this code does not wait for. Losing the
  // whole call because one column is missing would be a worse bug than the one
  // arbitration fixes, so drop it and read the rest.
  if (error) ({ data, error } = await read(DECISION_COLS));
  // The table itself arrives in a later migration than the code that reads it,
  // so a missing table degrades to "no calls yet" instead of a blank Today.
  if (error) return [];
  return ((data ?? []) as unknown as DecisionRow[]).map(toDecision);
}

/** The snapshot the NEXT brief diffs against: the most recent call before today. */
export async function previousSnapshot(profileId: string, beforeDate: string): Promise<DecisionSnapshot | null> {
  const { data, error } = await copilotDb()
    .from('copilot_decisions').select('snapshot')
    .eq('profile_id', profileId).lt('for_date', beforeDate)
    .order('for_date', { ascending: false }).limit(1).maybeSingle();
  if (error || !data?.snapshot || typeof data.snapshot !== 'object') return null;
  const snap = data.snapshot as Partial<DecisionSnapshot>;
  return typeof snap.sent === 'number' ? (snap as DecisionSnapshot) : null;
}

export interface SaveDecisionInput {
  forDate: string;
  runId: string | null;
  draft: DecisionDraft;
  dont: DontDraft | null;
  changed: Change[];
  snapshot: DecisionSnapshot;
  /** The named metric as it stands right now. The call is graded against this. */
  baseline: number;
}

/**
 * One call per day: a re-run of the brief replaces today's rather than stacking.
 *
 * Returns why it did not save, or null. It used to log to console.error and
 * return nothing, which is the failure docs/COPILOT.md already tells once: a
 * constraint rejected every promoted call, Today rendered the insight instead,
 * and nothing anyone could read said a call had been lost (invariant 13).
 */
export async function saveDecision(profileId: string, input: SaveDecisionInput): Promise<string | null> {
  const d = input.draft;
  const row: Record<string, unknown> = {
    profile_id: profileId,
    for_date: input.forDate,
    agent_run_id: input.runId,
    headline: d.headline,
    because: d.because ?? [],
    instead_of: d.instead_of ?? null,
    confidence: d.confidence === 'low' ? 'low' : 'high',
    missing: d.missing ?? null,
    topic: d.topic ?? null,
    dont_title: input.dont?.title ?? null,
    dont_why: input.dont?.why ?? null,
    changed: input.changed,
    snapshot: input.snapshot,
    verify_metric: d.verify_metric ?? 'none',
    verify_baseline: input.baseline,
    source_move_id: d.source_move_id ?? null,
  };
  const write = (r: Record<string, unknown>) =>
    copilotDb().from('copilot_decisions').upsert(r, { onConflict: 'profile_id,for_date' });
  let { error } = await write(row);
  if (error) {
    // Same reason as the read: on a database without the column, a call written
    // without its Move link beats no call at all.
    const { source_move_id: _dropped, ...rest } = row;
    ({ error } = await write(rest));
  }
  return error ? describeDbError(error) : null;
}

/**
 * Put a call drawn from a new plan in place of today's, while it is still
 * unanswered. The `pending` condition is in the write itself, so an answer that
 * lands between the read and this update is never overwritten. True when a row
 * changed; a string when the write failed.
 */
export async function replaceTodayCall(profileId: string, input: Omit<SaveDecisionInput, 'dont' | 'changed' | 'runId'>): Promise<boolean | string> {
  const d = input.draft;
  const cols: Record<string, unknown> = {
    headline: d.headline,
    because: d.because ?? [],
    instead_of: d.instead_of ?? null,
    confidence: d.confidence === 'low' ? 'low' : 'high',
    missing: d.missing ?? null,
    topic: d.topic ?? null,
    dont_title: null,
    dont_why: null,
    snapshot: input.snapshot,
    verify_metric: d.verify_metric ?? 'none',
    verify_baseline: input.baseline,
    source_move_id: d.source_move_id ?? null,
  };
  const write = (c: Record<string, unknown>) => copilotDb().from('copilot_decisions').update(c)
    .eq('profile_id', profileId).eq('for_date', input.forDate).eq('response', 'pending').select('id');
  let { data, error } = await write(cols);
  if (error) {
    const { source_move_id: _dropped, ...rest } = cols;
    ({ data, error } = await write(rest));
  }
  if (error) return describeDbError(error);
  return (data?.length ?? 0) > 0;
}

/**
 * What the user did about today's call. 'ignored' is never accepted here — it is
 * inferred by the sweep from a call that was still pending when the next one
 * arrived, because asking someone to self-report having ignored something
 * produces a flattering record rather than a true one.
 */
export async function respondToDecision(profileId: string, forDate: string, response: Exclude<DecisionResponse, 'pending' | 'ignored'>): Promise<Decision | null> {
  const write = (cols: string) => copilotDb()
    .from('copilot_decisions')
    .update({ response, responded_at: new Date().toISOString() })
    .eq('profile_id', profileId).eq('for_date', forDate)
    .select(cols).maybeSingle();
  let { data, error } = await write(DECISION_COLS_V2);
  // A tap on "I did it" must record even where source_move_id does not exist yet.
  if (error) ({ data, error } = await write(DECISION_COLS));
  if (error || !data) return null;
  await logEvent(profileId, 'decision_response', { for_date: forDate, response });
  return toDecision(data as unknown as DecisionRow);
}

export interface DecisionSweep { ignored: number; verified: number }

/**
 * Grade the open record before a new call is made. Two passes, both against the
 * ledger rather than against anyone's memory:
 *
 *  1. A call still pending when the next one arrives was ignored. This is
 *     inferred, never asked — a self-reported "did you do it?" produces a
 *     flattering record, and a flattering record is worth nothing.
 *  2. A call old enough to have landed gets its named metric read back. The
 *     metric window rolls, so a value can fall as well as rise; the delta is
 *     the signal, and a call that named a number which then went nowhere is a
 *     call that did not work, whatever it felt like at the time.
 *
 * Never throws: grading yesterday must not be able to stop today's brief.
 */
export async function gradeDecisions(profileId: string, opts: { now?: Date } = {}): Promise<DecisionSweep> {
  const out: DecisionSweep = { ignored: 0, verified: 0 };
  try {
    const db = copilotDb();
    const profile = await getProfile(profileId);
    if (!profile) return out;
    const now = opts.now ?? new Date();
    const today = todayIso(profile.timezone);

    const expired = await db.from('copilot_decisions')
      .update({ response: 'ignored', responded_at: now.toISOString() })
      .eq('profile_id', profileId).eq('response', 'pending').lt('for_date', today)
      .select('id');
    out.ignored = expired.data?.length ?? 0;

    const due = await db.from('copilot_decisions')
      .select('id, verify_metric')
      .eq('profile_id', profileId).is('verified_at', null)
      .lte('for_date', addDays(today, -VERIFY_AFTER_DAYS))
      .neq('verify_metric', 'none')
      .limit(30);
    const rows = (due.data ?? []) as Array<{ id: string; verify_metric: DecisionMetric }>;
    if (!rows.length) return out;

    const metrics = await loadMetrics(profileId, profile);
    // One update per distinct metric rather than one per row: at most five.
    const byMetric = new Map<DecisionMetric, string[]>();
    for (const r of rows) byMetric.set(r.verify_metric, [...(byMetric.get(r.verify_metric) ?? []), r.id]);
    for (const [metric, ids] of byMetric) {
      await db.from('copilot_decisions')
        .update({ verify_after: metricValue(metrics, metric), verified_at: now.toISOString() })
        .in('id', ids);
      out.verified += ids.length;
    }
  } catch (e) {
    console.error('[copilot] gradeDecisions failed', e);
  }
  return out;
}

/**
 * A nudge is a reminder about a particular day. Nothing ever closed one, so an
 * open row stayed on screen forever: "45 drafted messages are waiting for your
 * approval" was still in Also today days after that nudge stopped being written
 * at all, sitting directly under the card that already said it.
 */
const NUDGE_STALE_DAYS = 3;

export async function loadHome(profileId: string): Promise<HomeData | null> {
  const db = copilotDb();
  const profile = await getProfile(profileId);
  if (!profile) return null;
  const today = todayIso(profile.timezone);

  const [goals, insight, planRows, oppRows, sources, ctxCount, affinity, lastRun, lastCronRun, metrics, supplyRun, pushEnabled, diagRows, usage, queue, queueTotal, pipelineRows, decisionLog, movesRead, jobKeys, watchSources, jobsRun, openedRows, replyRows2, obligationRows, workingRows, commissionRows, recentRows, hunting, nightly, roadmapRuns, roadmapMarks, moneyRows, builtOutputs, labEvents, assetEvents, signalRows, proposalRows, voiceRows, pivotAnswered, page, dayRead] = await Promise.all([
    db.from('copilot_goals').select('*').eq('profile_id', profileId).eq('status', 'active').order('priority').then((r) => (r.data ?? []) as Goal[]),
    latestInsight(profileId, 'daily'),
    db.from('copilot_actions').select('*').eq('profile_id', profileId).eq('kind', 'plan').eq('for_date', today).in('status', ['open', 'done']).order('created_at').then((r) => (r.data ?? []) as Action[]),
    db.from('copilot_opportunities').select('*').eq('profile_id', profileId).in('status', ['new', 'saved']).order('created_at', { ascending: false }).limit(60).then((r) => ((r.data ?? []) as (Opportunity & { expires_at: string | null })[]).filter((o) => !o.expires_at || new Date(o.expires_at) > new Date()).slice(0, 40)),
    ensureSources(profileId),
    db.from('copilot_context_items').select('id', { count: 'exact', head: true }).eq('profile_id', profileId).then((r) => r.count ?? 0),
    typeAffinityFor(profileId),
    db.from('copilot_agent_runs').select('status, agent, finished_at').eq('profile_id', profileId).eq('kind', 'daily_brief').order('started_at', { ascending: false }).limit(1).maybeSingle().then((r) => (r.data as HomeData['lastRun']) ?? null),
    // Nightly runs only. brief.ts records the reason on every run, so this is
    // the one honest answer to "is anything happening while I am not looking".
    db.from('copilot_agent_runs').select('finished_at')
      .eq('profile_id', profileId).eq('kind', 'daily_brief')
      .filter('input_summary->>reason', 'eq', 'cron')
      .not('finished_at', 'is', null)
      .order('finished_at', { ascending: false }).limit(1).maybeSingle()
      .then((r) => (r.data?.finished_at as string | null) ?? null),
    loadMetrics(profileId, profile),
    db.from('copilot_agent_runs').select('finished_at').eq('profile_id', profileId).eq('kind', 'supply').order('started_at', { ascending: false }).limit(1).maybeSingle().then((r) => (r.data?.finished_at as string | null) ?? null),
    hasSubscription(profileId),
    loadDiagnosisRows(profileId),
    getUsage(profileId, periodKey(profile.timezone)),
    loadSendQueue(profileId),
    countOpenDrafts(profileId),
    // The pipeline: real businesses only, whatever state they are in. Dismissed
    // ones are gone; everything else has a place on the board.
    db.from('copilot_opportunities').select('*').eq('profile_id', profileId).eq('source_kind', 'sourced').in('status', ['new', 'saved', 'acted']).order('score', { ascending: false }).limit(200).then((r) => (r.data ?? []) as Opportunity[]),
    loadDecisions(profileId),
    loadMoves(profileId),
    availableJobs(profile),
    loadWatchSources(profileId),
    loadLastJobsRun(profileId),
    loadOpenedDrafts(profileId),
    loadUnresolvedReplies(profileId),
    loadObligations(profileId),
    loadWorking(profileId),
    loadCommissions(profileId),
    loadRecentRows(profileId),
    loadHunting(profileId),
    loadLastNightly(profileId),
    loadRoadmapRuns(profileId),
    loadRoadmapMarks(profileId),
    // What the bank says. Never throws: a missing table is `ready: false`, any other failure is `unreadable`.
    loadMoneyRows(profileId),
    // What the projects produced, for Work's Built. Never throws either.
    loadBuiltOutputs(profileId),
    // The Lab's bets, conversations and checkpoints. Never throws; a failed read is said on the tab.
    loadLabEvents(profileId),
    // The assets and their versions. Never throws either; Proof says a failed read.
    loadAssetEvents(profileId),
    // The count link's sign-ups, enquiries and sales (signal.ts). Never throws; its sheet says a failed read.
    loadSignals(profileId),
    // What Claude proposed, waiting on the person (proposals.ts). Never throws either.
    loadProposals(profileId),
    // The people found for bets (voices.ts). Never throws; the bet says a failed read.
    loadVoices(profileId),
    // The last answer to what a pivot on who buys left behind (era.ts pivotLeft).
    loadPivotAnswer(profileId),
    // The landing page online, and who opened it (livepage.ts). Never throws.
    loadPage(profileId, profile.timezone),
    // Sleep, tests and who was asked (day.ts). Never throws; Today says a failed read.
    readDay(profileId, today),
  ]);

  // Who each recent outcome was about. Most are businesses already in hand; a
  // win closes its opportunity and a dismissed one leaves the pipeline, so the
  // few that are not get one small read rather than rendering as "someone".
  const titleOf = new Map<string, string>();
  for (const o of [...pipelineRows, ...oppRows]) titleOf.set(o.id, o.title);
  const untitled = [...new Set(recentRows.outcomes.map((o) => o.opportunity_id).filter((id): id is string => !!id && !titleOf.has(id)))].slice(0, 60);

  // Join send-ready drafts onto today's plan, the latest outcome onto each
  // match, and the latest execution onto each pipeline row.
  const pipelineIds = pipelineRows.map((o) => o.id);
  const [execMap, outcomeMap, latestExecByOpp] = await Promise.all([
    executionsForActions(profileId, planRows.map((a) => a.id)),
    lastOutcomeByOpportunity(profileId, [...new Set([...oppRows.map((o) => o.id), ...pipelineIds])]),
    latestExecutionByOpportunity(profileId, pipelineIds),
    untitled.length
      ? db.from('copilot_opportunities').select('id, title').eq('profile_id', profileId).in('id', untitled)
        .then((r) => {
          // Said, not swallowed: without it every line about those businesses
          // loses its name and nothing on the screen says why.
          if (r.error) { recentRows.unreadable.push('business names'); return; }
          for (const row of (r.data ?? []) as Array<{ id: string; title: string }>) titleOf.set(row.id, row.title);
        })
      : null,
  ]);
  const objectiveOf = new Map(commissionRows.map((c) => [c.id, c.objective]));
  const recent: RecentLedger = {
    today,
    outcomes: recentRows.outcomes.map((o) => ({
      ...o,
      who: (o.commission_id ? objectiveOf.get(o.commission_id) : null) ?? (o.opportunity_id ? titleOf.get(o.opportunity_id) : null) ?? null,
    })),
    answered: recentRows.answered,
    focus: recentRows.focus,
    sentAt: recentRows.sentAt,
    unreadable: recentRows.unreadable,
  };
  const pipeline: PipelineRow[] = pipelineRows.map((o) => {
    const opportunity = { ...o, last_outcome: outcomeMap[o.id] ?? null };
    const execution = latestExecByOpp[o.id] ?? null;
    return { opportunity, execution, stage: stageOf(opportunity, execution) };
  });


  // Commission threads: the report is computed here rather than on the client so
  // the "since you last looked" count is settled against the same read the rest
  // of the screen was built from.
  // Only for mandates that are still live. A closed commission's log is history
  // the sheet can render from what it already has, and paying for it on every
  // tap of every mutation route is the cost of a screen nobody is looking at.
  // After the parallel block, because whether this read is worth making depends
  // on a result of it. Most accounts watch nothing and pay nothing.
  const watchMoveRows = await loadWatchMoveRows(profileId, watchSources.length > 0);

  const commissionEvents = await loadCommissionEvents(
    profileId,
    commissionRows.filter((c) => c.status !== 'done' && c.status !== 'stopped').map((c) => c.id),
  );
  const eventsByCommission = new Map<string, CommissionEvent[]>();
  for (const e of commissionEvents) eventsByCommission.set(e.commission_id, [...(eventsByCommission.get(e.commission_id) ?? []), e]);
  // Who has each job, what the app checked, what waits on the person, what
  // repeats (workers.ts, worklog.ts, repeats.ts). Each read degrades on its own
  // and says so: an empty hand-over log is also what a new account looks like.
  const hands = registry();
  const commissionIds = commissionRows.map((c) => c.id);
  const [work, acct, reps, worthBy] = await Promise.all([
    loadWork(profileId, commissionIds), loadAccounts(profileId), loadRepeats(profileId), loadWorth(profileId, commissionIds),
  ]);
  const records = recordsOf({ dispatches: work.log.dispatches, commissions: commissionRows, sentBack: sentBackIds(work.log), worth: worthBy });
  const createdOf = (id: string) => commissionRows.find((c) => c.id === id)?.created_at ?? null;
  const commissionThreads: CommissionThread[] = commissionRows.map((c) => {
    const events = eventsByCommission.get(c.id) ?? [];
    const report = reportOf(c, events, 6, work.log.checks.get(c.id)?.[0] ?? null);
    return {
      commission: c, report, line: commissionLine(c, report),
      work: threadWorkOf(c, { registry: hands, log: work.log, records, repeats: reps, createdOf, env: process.env }),
    };
  });

  // Anything in the send queue is rendered there, not in the plan too.
  const queueIds = new Set(queue.map((q) => q.id));
  const planWithExec = planRows.filter((a) => !queueIds.has(a.id)).map((a) => ({ ...a, execution: execMap[a.id] ?? null }));
  const shortlist = selectPlan(planWithExec, profile.capacity);
  const oppsWithOutcome = oppRows.map((o) => ({ ...o, last_outcome: outcomeMap[o.id] ?? null }));

  // What is already running. Every row is computed from rows the user created:
  // executions actually sent, the call they said they did, and when each watched
  // source was last read. Nothing here is asked of a model — which is also why it
  // replaces "Also today" rather than joining it.
  const nowTs = new Date();
  const sentWaiting = pipeline
    .filter((r) => r.stage === 'sent' && r.execution?.sent_at)
    .map((r) => ({ name: r.opportunity.contact?.name || r.opportunity.title, sentAt: r.execution!.sent_at! }));
  // Only a call the user SAID they did, and only before its metric is read back.
  // A refused call is not in motion, and a verified one belongs to the record.
  const liveCall = decisionLog.find((d) => d.response === 'did' && d.verify.after == null && !d.verify.verifiedAt) ?? null;
  const motion = inMotion({
    sent: sentWaiting,
    call: liveCall ? { headline: liveCall.headline, metric: liveCall.verify.metric, answeredAt: liveCall.for_date } : null,
    sources: watchSources.map((w) => ({ label: w.label, lastCheckedAt: w.last_checked_at, error: w.last_error })),
    // Moves from last night's watcher run, still open — what the sources found
    // and the user has not answered yet.
    finds: movesRead.moves.filter((m) => m.job === 'watch').length,
    now: nowTs,
  });

  // What the app saw and was never told the end of. Sends lead over outcomes:
  // an unconfirmed send corrupts `sent`, which every other number is computed
  // against, including the reply rate that decides whether the opener works.
  const opened = openedAwaitingAnswer(openedRows, nowTs);
  const unresolved = repliesAwaitingOutcome(replyRows2, nowTs);
  const capture = captureAsk({ opened, replies: unresolved, sentInWindow: metrics.sent, windowDays: metrics.window_days });

  // One currency for every figure (money/fx.ts), and the rates to put the
  // others into it: from the cache, fetched only for days it does not reach.
  const main = mainCurrency(profile.finance, goals);
  const fx = moneyRows.unreadable ? null : await ratesFor({ main, rows: moneyRows, finance: profile.finance ?? {}, today });

  // The money read, computed here from this load's rows so every figure on the
  // screen and the payer questions agree with one another. Payers are matched
  // against the businesses already in the pipeline, as suggestions only.
  const money = moneyHome({
    ready: moneyRows.ready,
    canRead: !!resolveStatementConfig(),
    imports: moneyRows.imports,
    txs: moneyRows.txs,
    payees: moneyRows.payees,
    accounts: moneyRows.accounts,
    today,
    currency: main,
    main,
    fx: fx?.table,
    fxMissing: fx?.missing,
    opportunities: pipelineRows.map((o) => ({ id: o.id, title: o.title })),
    unreadable: moneyRows.unreadable,
  });
  // Runway settles from the rows on every load, not only when a statement
  // lands. A rule change, a payer named on another device, a currency answered:
  // each left a finance row that no longer followed its rows, and the tile read
  // "Set it" beside a card that knew the burn to the peso. Written only when it
  // moved (financeFromRead returns the row itself otherwise), and a failed write
  // is said on the Runway sheet rather than shown as a runway that never came.
  let settleError: string | null = null;
  // The book's balance, read on its own: unreadable, runway is left as it was
  // and says why — settled without it, the cash the book gave would be wiped.
  let book: number | null = null;
  // The repeats beside it, for how long the money lasts. Null when unreadable: no figure, rather than one without the rent.
  const repeatsRead = pendingRepeats(profileId, today).catch((e: unknown) => { console.error('[copilot] repeats unread, so how long the money lasts falls back to runway:', e); return null; });
  try { book = fx ? await bookBalanceNow(profileId, profile.finance, today) : null; }
  catch (e) { settleError = e instanceof Error ? e.message : String(e); }
  const repeats = await repeatsRead;
  if (fx && !settleError) {
    const was: Finance = profile.finance ?? {};
    const settled = financeFromRead(was, moneyRows.ready ? money.read : null, new Date().toISOString(), {
      main, latest: (from, to) => latestRate(fx.table, from, to), book,
      // Only a statement read in after a typed monthly spend replaces it; the Money tab's daily rows do not.
      statementAt: statementAt(moneyRows.imports),
    });
    if (settled !== was) {
      const w = await writeSettledFinance(profileId, was, settled);
      if (w.error) settleError = `Runway could not be updated from your statements: ${w.error}`;
      else if (w.written) {
        profile.finance = settled;
        metrics.runway_months = computeRunwayMonths(settled);
      }
    }
  }

  // Runway stops being a snapshot that assumes nothing is owed in either
  // direction — which is never true of somebody running on invoices.
  const fin = profile.finance ?? {};
  const cashForecast = typeof fin.cash === 'number'
    ? forecast({ cash: fin.cash, monthlyBurn: fin.monthly_burn ?? null }, obligationRows, nowTs)
    : null;

  // The same money in days (money/lasts.ts): habits and bills, each on its day.
  // Rows or repeats that could not be read leave the average month to say it.
  const readable = moneyRows.ready && !moneyRows.unreadable && !!repeats;
  const names = new Map(moneyRows.payees.map((p) => [p.key, p.name]));
  const own = new Set(moneyRows.payees.filter((p) => p.role === 'self').map((p) => p.key));
  const lasts: Lasts | null = moneyLasts({
    finance: fin, main, fx: fx?.table ?? NO_RATES, today,
    txs: readable ? moneyRows.txs : [], repeats: repeats ?? {},
    recurring: money.read?.inMain ? money.read.recurring : [],
    obligations: obligationRows,
    own,
    nameOf: (key) => names.get(key) || displayName(key),
  });
  // Only from rows that were read: half the spending would be a pattern of its own.
  const seen = readable ? noticedFrom({
    day: dayRead.day, focus: dayRead.focus, txs: moneyRows.txs, recurring: money.read?.inMain ? money.read.recurring : [], repeats: repeats ?? {}, own,
    fx: fx?.table ?? NO_RATES, currency: main, today,
  }) : null;

  const opportunities = rankOpportunities(oppsWithOutcome, { capacity: profile.capacity, huntTypes: profile.hunt_types, typeAffinity: affinity });

  // The call, and the Move it was promoted from. The promoted Move is rendered
  // as the call, so it must not also appear in the stack below it — that is the
  // same instruction twice, which is the thing this whole redesign is against.
  const decision = decisionLog.find((d) => d.for_date === today) ?? null;
  const promotedId = decision?.source_move_id ?? null;
  const callMove = promotedId
    ? movesRead.moves.find((m) => m.id === promotedId) ?? await loadMoveById(profileId, promotedId)
    : null;
  const openMoves = promotedId ? movesRead.moves.filter((m) => m.id !== promotedId) : movesRead.moves;
  // The deck and the Moves list are fed from one split, so a gig post asked
  // about in the deck can never also be sitting in the list underneath it.
  const { deck: deckMoves, list: stackMoves } = splitApproachMoves(openMoves);

  // Needs the staged rows and the split, so it cannot ride in the Promise.all.
  const triage = await loadTriage(profileId, pipeline, deckMoves);
  // Every "Draft it" in the deck adds to the send queue. With forty-one drafts
  // already written and the oldest two days old, asking for more input at the
  // top of the funnel is the avoidance this whole app exists to interrupt — so
  // the deck is held, and says so, rather than quietly serving another twenty.
  // The same rule already gated "find new matches"; it just lived in a view file
  // and guarded one button. Watched-feed cards are exempt: keeping one costs
  // nothing and writes no draft.
  const queueBacked = queueIsBacked(queue.length, oldestWaitDays(queue.map((q) => q.execution.created_at), new Date()));
  const triageHeld = queueBacked && triage.some((c) => c.source === 'opportunity');
  const shownTriage = triageHeld ? triage.filter((c) => c.source === 'move') : triage;

  const diagnosis = diagnose({ ...diagRows, offer: profile.offer ?? {}, targetSegments: profile.target_segments, now: new Date() });

  // What the count link recorded, on the person's own day: sign-ups and
  // enquiries for the bets and the chain to count; sales are outcomes already.
  const sig = signalsFromEvents(signalRows.rows);
  const signals: SignalHome = {
    made: sig.made,
    recent: sig.signals.slice(0, 12),
    days: sig.signals
      .filter((s): s is typeof s & { kind: 'signup' | 'enquiry' } => s.counted && (s.kind === 'signup' || s.kind === 'enquiry'))
      .map((s) => ({ kind: s.kind, on: dayIn(s.at, profile.timezone) ?? s.at.slice(0, 10) })),
    counts: { signup: 0, enquiry: 0, sale: 0, ...Object.fromEntries((['signup', 'enquiry', 'sale'] as const).map((k) => [k, sig.signals.filter((s) => s.kind === k && s.counted).length])) },
    failed: sig.signals.filter((s) => s.failed).length,
    unreadable: signalRows.unreadable,
  };

  // Every bet read against the rows the diagnosis already holds — every send
  // and every outcome, all time — and the projects already loaded. No read of
  // its own beyond the events, so a bet and the funnel count the same rows.
  const lab = labHome({
    events: labEvents.rows,
    shelfEvents: labEvents.shelfRows,
    ideaRunEvents: labEvents.runRows,
    planRunEvents: labEvents.planRunRows,
    unreadable: labEvents.unreadable,
    timezone: profile.timezone,
    today,
    sends: diagRows.executions.filter((e) => e.approval_state === 'sent').map((e) => e.sent_at),
    outcomes: diagRows.outcomes,
    finished: commissionRows.filter((c) => c.status === 'done').map((c) => c.closed_at),
    signals: signals.days,
    pageHits: page.hits.map((h) => ({ kind: h.kind, on: h.on })),
  });
  // What each pivot restarted is judged on the rows from its day on (era.ts):
  // counted here, where the rows are, because the payload carries totals only.
  const pivotDays = Object.values(restartsOf(lab.checkpoints)).map((r) => r!.on);
  if (pivotDays.length) lab.eras = erasFor(pivotDays, diagRows, profile.timezone, profile.offer ?? {}, profile.target_segments);
  lab.voices = voiceRows;
  // What the last pivot on who buys left behind: the businesses found for the
  // old buyers, the drafts written to them, the segments Maps still searches.
  // Read off rows already loaded — the pipeline and the queue — so the card's
  // numbers are the ones Swipe and the queue show.
  const left: PivotLeft | null = pivotLeft({
    day: restartsOf(lab.checkpoints).who?.on ?? null,
    answered: pivotAnswered,
    segments: profile.target_segments,
    pool: pipelineRows.filter((o) => o.status === 'new' || o.status === 'saved').map((o) => ({
      id: o.id, day: dayIn(o.created_at, profile.timezone), segment: segmentOf(o as DiagnoseInput['opportunities'][number], profile.target_segments),
    })),
    drafts: queue.map((q) => ({ opp: q.opp?.id ?? null })),
  });
  const assets = assetsHome({ events: assetEvents.rows, unreadable: assetEvents.unreadable, offer: profile.offer });
  // Every sale, all time, for Proof's history — from the diagnosis's own rows,
  // with the business named where the sale was logged against one.
  const oppTitle = new Map(diagRows.opportunities.map((o) => [o.id, o.title]));
  const wins = diagRows.outcomes
    .filter((o) => o.kind === 'won' && !!o.occurred_at)
    .map((o) => ({ at: o.occurred_at as string, amount: typeof o.amount === 'number' && Number.isFinite(o.amount) ? o.amount : null, who: (o.opportunity_id ? oppTitle.get(o.opportunity_id) : null) ?? o.note?.trim().slice(0, 80) ?? null }))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 100);

  // The record is what makes "you keep doing this and it does not work"
  // possible; nothing else in the app can see it.
  const edge = growthEdge(diagnosis, { deadTopic: decisionReview(decisionLog).deadTopic });

  return {
    profile,
    goals,
    insight,
    // Today's call leads the screen; the rest of the log is the record on Signals.
    decision,
    callMove,
    decisionLog,
    plan: shortlist,
    queue,
    /**
     * Open drafts including the ones the queue cannot render. The difference is
     * drafts whose action row has gone: counted by awaiting_approval, invisible
     * here, unsendable, and the reason the header and the call disagreed by ten
     * on the live account. Shown only where it changes what somebody decides —
     * the confirmation before clearing.
     */
    queueTotal,
    pipeline,
    billing: {
      plan: isPlanKey(profile.plan) ? profile.plan : 'free',
      effective: effectivePlan(profile).key,
      status: profile.plan_status ?? 'active',
      renewsAt: profile.plan_renews_at ?? null,
      cancelsAtPeriodEnd: !!profile.plan_cancels_at_period_end,
      matches: {
        used: usage.matches,
        limit: effectivePlan(profile).limits.matchesPerMonth,
        remaining: remaining(effectivePlan(profile).limits.matchesPerMonth, usage.matches),
      },
      checkoutReady: billingConfigured(),
    },
    motion,
    capture,
    opened,
    unresolved,
    obligations: obligationRows,
    forecast: cashForecast,
    lasts,
    day: dayRead.day,
    noticed: seen,
    opportunities,
    diagnosis,
    edge,
    sources,
    watchSources,
    /**
     * What the app knows about this business. The whole file, proposals
     * included — the sheet needs the ones waiting on a yes, and only
     * workingBrief filters to what a prompt may see.
     */
    working: workingRows,
    workingProgress: workingProgress(workingRows),
    /**
     * Work the app owns, newest first, each with its report already computed.
     * The one part of Today that is neither an instruction nor a draft waiting
     * on the user — it is what happened while they were not looking.
     */
    commissions: commissionThreads,
    built: builtOutputs,
    lab,
    pivotLeft: left,
    page,
    assets,
    signals,
    proposals: { open: openProposals(proposalRows.rows, today), unreadable: proposalRows.unreadable },
    wins,
    /** A model to write with: Proof offers its ideas and drafts only where one can (invariant 7). */
    ai: !!resolveLlmConfig(),
    /**
     * Whether anything is actually on the other end of a commission.
     *
     * Without a worker a granted mandate sits saying "nothing back yet" forever,
     * which is true and useless — the user cannot tell an idle contractor from
     * an absent one. The sheet says which.
     */
    workerConnected: jobKeys.includes('commission'),
    workers: workerCards(hands, records),
    workerProblems: hands.problems,
    compareLine: compareLine(hands, records),
    workUnreadable: work.unreadable ?? reps.unreadable,
    accounts: {
      list: acct.accounts.map((a) => ({ id: a.id, name: a.name, server: a.server, how: a.how, at: a.at })),
      // Only where something can use one: the Claude agent is the worker that
      // sends through an account (invariant 7).
      canConnect: hands.workers.some((w) => w.via === 'managed'),
      unreadable: acct.unreadable,
    },
    /**
     * What each source has actually produced, keyed by source id. An object
     * rather than a Map because this crosses the wire as JSON, and a Map
     * serialises to `{}`.
     */
    sourceYield: Object.fromEntries(sourceYield(watchMoveRows, watchSources, nowTs)),
    contextCount: ctxCount,
    triage: shownTriage,
    /** Why the deck is not asking about businesses today. Null when it is. */
    triageHeld: triageHeld ? ('queue' as const) : null,
    moves: stackMoves,
    // Only ever a reason for an EMPTY list. A move on screen answers the
    // question by existing — including one promoted to the call.
    movesBlocked: movesRead.moves.length ? null
      : movesRead.tableMissing ? 'migration'
      : jobKeys.length === 0 ? 'no_sensor'
      // Sensors are connected and a run has happened: the list is empty because
      // nothing new was found, which is a report rather than the silence it used
      // to render. Still null before the first run, when there is nothing to say.
      : jobsRun ? 'quiet'
      : null,
    jobsRun,
    needsBrief: !insight || insight.for_date !== today,
    // Configured to look, and nothing found. Deliberately not "has supply ever
    // run": an account whose matches were all dismissed is in the same
    // position as a new one, and a fresh look is the right answer for both.
    // Spending credits without being asked is guarded where it should be —
    // the route enforces the monthly allowance and a 10-a-day rate limit.
    needsFirstSupply:
      profile.target_segments.length > 0
      && !!(profile.target_area || profile.location)
      && metrics.pipeline.sourced === 0
      && remaining(effectivePlan(profile).limits.matchesPerMonth, usage.matches) > 0,
    lastRun,
    lastCronRun,
    nightly,
    roadmap: {
      enabled: !!resolvePlanConfig(),
      latest: roadmapRuns.latest,
      current: roadmapRuns.current,
      previous: roadmapRuns.previous,
      marks: roadmapMarks.marks,
      experiments: roadmapMarks.experiments,
      // Either read failing is said on the Path; a plan without its ticks would show done steps as open.
      unreadable: roadmapRuns.unreadable ?? roadmapMarks.unreadable,
    },
    metrics,
    recent,
    hunting,
    money: { ...money, settleError },
    generatedAt: nowTs.toISOString(),
    supplyLastRun: supplyRun,
    account: { email: profile.email, verified: !!profile.email_verified_at },
    push: { publicKey: vapidPublicKey(), enabled: pushEnabled },
    channels: channelsConfigured(profile),
  };
}

export async function setCapacity(profileId: string, capacity: Capacity) {
  await copilotDb().from('copilot_profiles').update({ capacity }).eq('id', profileId);
  await logEvent(profileId, 'capacity_set', { capacity });
}

export async function setOpportunityStatus(profileId: string, id: string, status: Opportunity['status']) {
  const db = copilotDb();
  const { data } = await db.from('copilot_opportunities').update({ status }).eq('id', id).eq('profile_id', profileId).select('id, type, title').maybeSingle();
  if (!data) return null;
  const map: Record<string, string> = { saved: 'opportunity_saved', dismissed: 'opportunity_dismissed', acted: 'opportunity_acted', new: 'opportunity_reset' };
  await logEvent(profileId, map[status], { opportunity_id: id, type: data.type, title: data.title });
  return data;
}

export async function upsertGoal(profileId: string, goal: Partial<Goal> & { title?: string; id?: string; due_on?: string | null }) {
  const db = copilotDb();
  let horizon = goal.horizon_days;
  // A date, stored as the horizon that lands on it from the day the goal was
  // written (due.ts) — no column to migrate, and every reader counts down from
  // the same two fields. Null clears it: a goal with no date says so, rather
  // than carrying the ninety days the table defaults to.
  if (goal.due_on !== undefined) {
    if (goal.due_on === null) horizon = null;
    else {
      const profile = await getProfile(profileId);
      const today = todayIso(profile?.timezone);
      if (goal.due_on < today) throw new Error('Pick a date from today on.');
      const { data: row } = goal.id
        ? await db.from('copilot_goals').select('created_at').eq('id', goal.id).eq('profile_id', profileId).maybeSingle()
        : { data: null };
      horizon = horizonFor(goal.due_on, (row as { created_at?: string } | null)?.created_at ?? null, today);
      if (horizon == null) throw new Error('Pick a date after the day this goal was written.');
    }
  }
  const patch = {
    title: goal.title, metric: goal.metric, unit: goal.unit, target_value: goal.target_value, current_value: goal.current_value,
    horizon_days: horizon, priority: goal.priority, status: goal.status, note: goal.note,
  };
  Object.keys(patch).forEach((k) => (patch as Record<string, unknown>)[k] === undefined && delete (patch as Record<string, unknown>)[k]);
  if (goal.id) {
    const { data, error } = await db.from('copilot_goals').update(patch).eq('id', goal.id).eq('profile_id', profileId).select('*').single();
    if (error) throw error;
    await logEvent(profileId, 'goal_updated', { goal_id: goal.id, ...patch });
    return data as Goal;
  }
  if (!goal.title) throw new Error('title required');
  const { data, error } = await db.from('copilot_goals').insert({ profile_id: profileId, ...patch, title: goal.title }).select('*').single();
  if (error) throw error;
  await logEvent(profileId, 'goal_created', { goal_id: data.id, title: goal.title });
  return data as Goal;
}

export async function requestSource(profileId: string, key: SourceKey) {
  await ensureSources(profileId);
  await copilotDb().from('copilot_context_sources').update({ status: 'requested' }).eq('profile_id', profileId).eq('source_key', key);
  await logEvent(profileId, 'source_requested', { source_key: key });
}

/**
 * The two numbers, typed. A number changed here is marked typed, with when, so
 * a statement from before today cannot overwrite it (money/ledger.ts
 * financeFromRead); a number left as it was keeps where it came from, so saving
 * the currency does not turn a balance read off the bank into a typed guess.
 */
export async function setFinance(profileId: string, finance: Finance & { cash_currency?: string; burn_currency?: string; burn_from_rows?: boolean }) {
  const prev: Finance = (await getProfile(profileId))?.finance ?? {};
  // "Use the estimate": the typed monthly spend goes, and the settle below writes the rows' in its place.
  if (finance.burn_from_rows) {
    const { error } = await copilotDb().from('copilot_profiles').update({ finance: burnFromRows(prev, new Date().toISOString()) }).eq('id', profileId);
    if (error) throw new Error(describeDbError(error, 'Could not save runway.'));
    await logEvent(profileId, 'finance_updated', { monthly_burn: 'from rows' });
    await refreshFinance(profileId);
    return;
  }
  const goals = await moneyGoals(profileId);
  // A main currency chosen here is the whole app's; the numbers typed with it
  // are in whichever currency the person typed them in.
  const withMain: Finance = finance.main_currency ? { ...prev, main_currency: finance.main_currency } : prev;
  const main = mainCurrency(withMain, goals);
  const clean = finance.cash === undefined && finance.monthly_burn === undefined && finance.main_currency
    ? { ...withMain, updated_at: new Date().toISOString() }
    : financeFromTyped(withMain, { cash: finance.cash, monthly_burn: finance.monthly_burn, currencies: { cash: finance.cash_currency, monthly_burn: finance.burn_currency } }, new Date().toISOString(), main);
  const { error } = await copilotDb().from('copilot_profiles').update({ finance: clean }).eq('id', profileId);
  if (error) throw new Error(describeDbError(error, 'Could not save runway.'));
  await logEvent(profileId, 'finance_updated', { monthly_burn: clean.monthly_burn ?? null, cash: clean.cash ?? null, currency: clean.currency ?? null, main });
  // Converted now, not on the next load: a number typed in pesos in a dollar
  // app, or a main currency just changed, needs the newest rate to mean anything.
  await refreshFinance(profileId);
}

/**
 * Save targeting. Dropping a segment also retires that segment's waiting drafts
 * and sets its businesses aside (status only — reversible in SQL), so Pipeline
 * and Today stop showing work the user just said they do not want.
 */
export async function setTargeting(profileId: string, t: { target_segments?: string[]; target_area?: string | null }): Promise<{ dropped: number; ignored: string[] }> {
  const db = copilotDb();
  const before = await getProfile(profileId);
  const patch: Record<string, unknown> = {};
  // A one-letter segment is a typo, and it is searched exactly as typed: one
  // live account's Matches filled with sixty unrelated businesses under the
  // segment "m". Refused here and named back to the caller, so the save says
  // what it left out rather than dropping it quietly.
  const typed = t.target_segments?.map((x) => x.trim()).filter(Boolean);
  const ignored = (typed ?? []).filter((x) => !isSearchableSegment(x));
  const segments = typed?.filter(isSearchableSegment).slice(0, 8);
  if (segments) patch.target_segments = segments;
  if (t.target_area !== undefined) patch.target_area = t.target_area?.trim() || null;
  if (Object.keys(patch).length) await db.from('copilot_profiles').update(patch).eq('id', profileId);
  await logEvent(profileId, 'targeting_updated', patch);

  let dropped = 0;
  // Compared against what was SAVED, not what was typed: re-saving a list that
  // still holds a refused segment removes it, and the businesses found under it
  // are set aside like any dropped segment's.
  if (before && segments) {
    const norm = (s: string) => s.trim().toLowerCase();
    const next = new Set(segments.map(norm));
    const removed = before.target_segments.map(norm).filter((s) => s && !next.has(s));
    if (removed.length) {
      const { data } = await db.from('copilot_opportunities').select('id, data, status, source, source_kind, reason, title')
        .eq('profile_id', profileId).eq('source_kind', 'sourced').in('status', ['new', 'saved']);
      const removedSet = new Set(removed);
      const ids = ((data ?? []) as DiagnoseInput['opportunities']).filter((o) => { const s = segmentOf(o, removed); return !!s && removedSet.has(s); }).map((o) => o.id);
      if (ids.length) {
        await cancelOpenDrafts(profileId, { reason: 'segment_dropped', opportunityIds: ids });
        await db.from('copilot_opportunities').update({ status: 'dismissed' }).in('id', ids);
        await logEvent(profileId, 'segment_dropped', { segments: removed, businesses: ids.length });
        dropped = ids.length;
      }
    }
  }
  return { dropped, ignored };
}

/**
 * Save the offer. When it changes materially, every opener written from the old
 * offer is retired and rewritten from the new one right away, so the queue is
 * full of the user's own words the moment they save — not three days later.
 */
/**
 * Who changed the offer, and why, for its history (assets.ts): the person by
 * default; the AI when they made a version it wrote theirs; the bet it was for.
 */
export interface OfferMeta { by?: Maker; note?: string | null; bet?: string | null; model?: string | null }

export async function setOffer(profileId: string, offer: Offer, meta: OfferMeta = {}): Promise<{ offer: Offer; rewritten: number }> {
  const before = await getProfile(profileId);
  const clean: Offer = {
    sells: offer.sells?.trim().slice(0, SELLS_MAX) || undefined,
    for_who: offer.for_who?.trim().slice(0, 120) || undefined,
    problem: offer.problem?.trim().slice(0, 240) || undefined,
    price_band: offer.price_band?.trim().slice(0, 60) || undefined,
    proof_url: offer.proof_url?.trim().slice(0, 300) || undefined,
    // How buyers find you survives a save of the other fields: a sheet that
    // does not show it must not erase it.
    found_by: isFoundBy(offer.found_by) ? offer.found_by : isFoundBy(before?.offer?.found_by) ? before!.offer!.found_by : undefined,
  };
  const { error } = await copilotDb().from('copilot_profiles').update({ offer: clean }).eq('id', profileId);
  if (error) throw new Error(describeDbError(error, 'Could not save your offer.'));
  // The offer is the single biggest lever on message quality, so it is context too.
  const line = [clean.sells && `I sell ${clean.sells}`, clean.for_who && `to ${clean.for_who}`, clean.problem && `— the problem it solves: ${clean.problem}`, clean.price_band && `(${clean.price_band})`].filter(Boolean).join(' ');
  if (line) await addContextItem(profileId, { source: 'offer', kind: 'fact', content: line, weight: 1.6 });
  await logEvent(profileId, 'offer_updated', { has_proof: !!clean.proof_url });
  if (!sameOffer(before?.offer, clean) && clean.sells) await recordOfferVersion(profileId, before?.offer ?? null, clean, meta);

  let rewritten = 0;
  if (before && offerChangedMaterially(before.offer, clean) && !offerIsEmpty(clean)) {
    const { opportunityIds } = await cancelOpenDrafts(profileId, { reason: 'offer_changed' });
    rewritten = await regenerateOpeners({ ...before, offer: clean }, opportunityIds);
    // The web searches were planned from the old offer. Retired here, planned
    // again from this one on the next run — the user changes what they sell,
    // not what the app looks for.
    await retireAutoHunts(profileId, 'Retired: the offer changed');
  }
  return { offer: clean, rewritten };
}

/**
 * The offer's next version in its history. The first time one is recorded, the
 * offer it replaces goes in first, undated — it was written before the history
 * began, and a date it does not have would be invented. A failure here leaves
 * the save standing and the history short; the asset list then shows the offer
 * in use as changed where the history does not reach, so the gap is on screen
 * rather than hidden (invariant 13).
 */
async function recordOfferVersion(profileId: string, prior: Offer | null, next: Offer, meta: OfferMeta): Promise<void> {
  try {
    await ensureOfferHistory(profileId, prior);
    await insertAssetEvent(profileId, ASSET_VERSION, offerVersionPayload(next, {
      by: meta.by ?? 'you', note: meta.note ?? null, bet: meta.bet ?? null, model: meta.by === 'ai' ? meta.model ?? null : null,
    }));
  } catch (e) {
    console.error('[copilot] offer version not recorded', profileId, e instanceof Error ? e.message : e);
  }
}

/** An offer version's payload: the fields, and the text the screen shows for them. */
function offerVersionPayload(o: Offer, extra: Record<string, unknown>): Record<string, unknown> {
  const f = offerFields(o);
  return { asset: OFFER_ASSET, kind: 'offer', title: (f.sells ?? '').slice(0, 80), offer: f, body: offerBody(f), ...extra };
}

/**
 * The offer's history, started: when none is recorded yet, the offer in use
 * goes in as the first version, undated. Called before anything is recorded
 * after it — a save, or a version the AI writes — so the offer the person had
 * is never pushed out of its own history by the first change to it. Throws.
 */
export async function ensureOfferHistory(profileId: string, offer: Offer | null | undefined): Promise<void> {
  if (!offer?.sells?.trim()) return;
  const { data, error } = await copilotDb().from('copilot_events').select('id').eq('profile_id', profileId)
    .eq('event_type', ASSET_VERSION).filter('payload->>asset', 'eq', OFFER_ASSET).limit(1);
  if (error) throw new Error(describeDbError(error, 'Could not read the offer\'s history.'));
  if (!data?.length) await insertAssetEvent(profileId, ASSET_VERSION, offerVersionPayload(offer, { by: 'you', undated: true, note: 'Written before the history began' }));
}

/**
 * How buyers find the business, on its own: no draft is rewritten and no brief
 * rebuilt for it, because no message says it — it only changes how Proof reads
 * the parts the app cannot count.
 */
export async function setFoundBy(profileId: string, value: FoundBy | null): Promise<void> {
  const p = await getProfile(profileId);
  if (!p) throw new Error('Not found');
  const offer: Offer = { ...(p.offer ?? {}) };
  if (value) offer.found_by = value; else delete offer.found_by;
  const { error } = await copilotDb().from('copilot_profiles').update({ offer }).eq('id', profileId);
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
  await logEvent(profileId, 'found_by_set', { found_by: value });
}

export async function setSendMode(profileId: string, mode: SendMode, emailFrom?: string | null) {
  const patch: Record<string, unknown> = { send_mode: mode };
  if (emailFrom !== undefined) patch.email_from = emailFrom?.trim() || null;
  await copilotDb().from('copilot_profiles').update(patch).eq('id', profileId);
  await logEvent(profileId, 'send_mode_set', { mode });
}

// — watch sources —
// Where this profile looks. Rows rather than an ADAPTERS array, because the
// three compiled-in adapters all answered the same question and only one
// person's world asks it. See supabase/migrations/20260912_copilot_watch.sql.

const SOURCE_COLS = 'id, kind, url, label, intent, every_hours, status, seen_ids, last_checked_at, last_error, created_at';
/** 20260915 adds discovered_by. Read separately so an unapplied migration costs
 *  the provenance line and not the whole sheet. */
const SOURCE_COLS_V2 = `${SOURCE_COLS}, discovered_by`;

/**
 * Every source on file, newest first. Returns an empty list on any error — the
 * table ships in a migration applied by hand, so until somebody runs it the
 * Sources sheet must read as "none added yet" rather than take Today down.
 */
export async function loadWatchSources(profileId: string): Promise<WatchSource[]> {
  const read = (cols: string) => copilotDb().from('copilot_sources').select(cols)
    .eq('profile_id', profileId).order('created_at', { ascending: false }).limit(30);
  let { data, error } = await read(SOURCE_COLS_V2);
  if (error) ({ data, error } = await read(SOURCE_COLS));
  if (error) return [];
  return (data ?? []) as unknown as WatchSource[];
}

/**
 * Every watcher Move ever written, as the two columns yield needs.
 *
 * Read wide and unbounded where the keep-rate is capped at 200: that rate is
 * about what somebody does lately, but a source's record is its whole life, and
 * a feed that earned its place for three months should not read as noise
 * because last fortnight was quiet. Watcher Moves are never deleted —
 * supersedeMoves only touches open rows of supersedes:true jobs — so this is the
 * complete history, and it is the reason no counter column exists.
 */
export async function loadWatchMoveRows(profileId: string, hasSources = true): Promise<WatchMoveRow[]> {
  // Nothing watched, nothing to attribute. loadHome runs on ~20 mutation routes
  // as well as the home GET, and on an account with no sources this was a full
  // scan of the watcher Move history on every single tap to render a line
  // inside a sheet that has no rows in it.
  if (!hasSources) return [];
  const { data, error } = await copilotDb().from('copilot_moves')
    .select('external_id, status')
    .eq('profile_id', profileId).eq('job', 'watch').limit(2000);
  // No moves table, or none yet: every source reads as 'new', which is true.
  if (error) return [];
  return (data ?? []) as unknown as WatchMoveRow[];
}

/** How many a profile may watch. Every source is a model call a night. */
export const MAX_WATCH_SOURCES = 12;

/**
 * Add or edit one source. Upserts on (profile_id, url), so pasting the same feed
 * twice edits the first rather than paying for it twice a night.
 */
export async function saveWatchSource(profileId: string, patch: {
  id?: string; url?: string; label?: string; intent?: string | null;
  kind?: WatchSource['kind']; every_hours?: number; status?: WatchSource['status'];
  discovered_by?: WatchSource['discovered_by'];
}): Promise<WatchSource | null> {
  if (patch.id) {
    const row: Record<string, unknown> = {};
    if (patch.label !== undefined) row.label = patch.label.slice(0, 80);
    if (patch.intent !== undefined) row.intent = patch.intent?.slice(0, 200) || null;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.every_hours !== undefined) row.every_hours = patch.every_hours;
    // Re-enabling a source clears the error with it: leaving the old message on
    // a card the user just fixed reads as "still broken".
    if (patch.status === 'active') row.last_error = null;
    const { data, error } = await copilotDb().from('copilot_sources').update(row)
      .eq('profile_id', profileId).eq('id', patch.id).select(SOURCE_COLS).maybeSingle();
    if (error) throw error;
    return (data as unknown as WatchSource) ?? null;
  }

  if (!patch.url) return null;
  const existing = await loadWatchSources(profileId);
  if (existing.length >= MAX_WATCH_SOURCES && !existing.some((s) => s.url === patch.url)) {
    throw new Error(`You can watch ${MAX_WATCH_SOURCES} sources. Remove one first.`);
  }
  const row = {
    profile_id: profileId,
    url: patch.url.slice(0, 600),
    label: (patch.label || patch.url).slice(0, 80),
    intent: patch.intent?.slice(0, 200) || null,
    kind: patch.kind ?? 'feed',
    every_hours: patch.every_hours ?? 24,
    status: 'active',
    last_error: null,
  };
  const write = (extra: Record<string, unknown>, cols: string) => copilotDb().from('copilot_sources')
    .upsert({ ...row, ...extra }, { onConflict: 'profile_id,url' }).select(cols).maybeSingle();
  // Provenance is the nice-to-have and the source is the point: if 20260915 has
  // not been run, adding a feed still has to work.
  let { data, error } = await write({ discovered_by: patch.discovered_by ?? 'user' }, SOURCE_COLS_V2);
  if (error) ({ data, error } = await write({}, SOURCE_COLS));
  if (error) throw error;
  await logEvent(profileId, 'watch_source_added', { url: patch.url, kind: patch.kind ?? 'feed', discovered_by: patch.discovered_by ?? 'user' });
  return (data as unknown as WatchSource) ?? null;
}

export async function deleteWatchSource(profileId: string, id: string): Promise<void> {
  await copilotDb().from('copilot_sources').delete().eq('profile_id', profileId).eq('id', id);
}

/**
 * Record a check. Always called, including on failure — a source that errors
 * must still have its clock moved or it is retried on every run forever.
 */
export async function markWatchSourceChecked(
  profileId: string,
  id: string,
  patch: { seen_ids?: string[]; error?: string | null },
): Promise<void> {
  // A failure records the message and nothing else. Setting status='error' here
  // was the first version and it was wrong: dueSources only reads active
  // sources, so one 502 from Reddit on one night disabled that feed forever and
  // the only way back was Pause then Resume. A dead feed costs one fetch a night
  // — no model call, since the judge only runs when there are items — and a feed
  // that is down today usually is not tomorrow. The card says what went wrong;
  // pausing it is the user's call to make.
  const row: Record<string, unknown> = { last_checked_at: new Date().toISOString(), last_error: patch.error ?? null };
  if (patch.seen_ids) row.seen_ids = patch.seen_ids;
  await copilotDb().from('copilot_sources').update(row).eq('profile_id', profileId).eq('id', id);
}

/**
 * Delete the account and everything belonging to it.
 *
 * Every child table declares `on delete cascade` from copilot_profiles, so one
 * delete takes goals, opportunities, executions, outcomes, decisions, moves,
 * insights, context, push subscriptions and watched sources with it. That is
 * checked by the migrations rather than restated here as a list that would rot.
 *
 * Two deliberate exceptions:
 *
 * - `copilot_billing_events` is `on delete set null`. Payment records have to
 *   survive the account they belonged to; Stripe is the system of record and is
 *   legally required to keep them. Nulling the link is what makes the row
 *   unattributable from this side while leaving the ledger intact.
 * - Login tokens are ALSO deleted by email, not just by the cascade. A token
 *   issued before a profile was linked carries a null profile_id, so the
 *   cascade misses it — and a live sign-in link outliving the account it was
 *   for is the one thing deletion absolutely cannot leave behind.
 */
export async function deleteAccount(profileId: string): Promise<void> {
  const db = copilotDb();
  const profile = await getProfile(profileId);
  if (profile?.email) {
    await db.from('copilot_login_tokens').delete().ilike('email', profile.email);
  }
  const { error } = await db.from('copilot_profiles').delete().eq('id', profileId);
  if (error) throw error;
}

/**
 * What was sent, whether it was answered, and who it went to.
 *
 * Close to loadConversations but not the same read, and deliberately so: that
 * one feeds a prompt and is capped at three per bucket to protect a token
 * budget. This one feeds a Move that prints the messages, so it needs the true
 * silent COUNT — "3 of the 3 I am showing you" and "3 of 19" are different
 * sentences — and it needs the business name, because whether an opener used it
 * is the most checkable difference between one that worked and one that did not.
 */
export async function loadSilence(profileId: string, now = new Date()): Promise<SentMessage[]> {
  const db = copilotDb();
  const { data: rows, error } = await db.from('copilot_executions')
    .select('id, body, sent_at, opportunity_id')
    .eq('profile_id', profileId).eq('approval_state', 'sent')
    .order('sent_at', { ascending: false }).limit(60);
  if (error || !rows?.length) return [];
  const sent = rows as Array<{ id: string; body: string | null; sent_at: string | null; opportunity_id: string | null }>;

  const oppIds = [...new Set(sent.map((r) => r.opportunity_id).filter((id): id is string => !!id))];
  const [titles, repliedIds] = await Promise.all([
    (async () => {
      const map = new Map<string, string>();
      if (!oppIds.length) return map;
      const { data } = await db.from('copilot_opportunities').select('id, title, contact').in('id', oppIds);
      for (const o of (data ?? []) as Array<{ id: string; title: string; contact: Opportunity['contact'] }>) {
        map.set(o.id, o.contact?.name || o.title);
      }
      return map;
    })(),
    (async () => {
      const { data } = await db.from('copilot_outcomes').select('execution_id')
        .eq('profile_id', profileId).eq('kind', 'reply').in('execution_id', sent.map((r) => r.id));
      return new Set(((data ?? []) as Array<{ execution_id: string | null }>).map((r) => r.execution_id).filter((id): id is string => !!id));
    })(),
  ]);

  // Silence is only silence after NO_REPLY_AFTER_DAYS, the same wait
  // gradeDecisions uses: a message sent yesterday and not yet answered is not
  // evidence of anything, and counting it would make every busy week look broken.
  const silenceBefore = now.getTime() - NO_REPLY_AFTER_DAYS * 86_400_000;
  return sent
    .filter((r): r is typeof r & { sent_at: string } => !!r.sent_at && !!r.body?.trim())
    .filter((r) => repliedIds.has(r.id) || new Date(r.sent_at).getTime() < silenceBefore)
    .map((r) => ({
      text: trimMessage(r.body, SENT_TEXT_MAX),
      business: r.opportunity_id ? titles.get(r.opportunity_id) ?? null : null,
      sentAt: r.sent_at,
      replied: repliedIds.has(r.id),
    }));
}

/**
 * The nightly pass's own row: one per pass, whoever started it, so the screen
 * can say what the last night did without reading four tables. The kind is new,
 * but the column is free text, so this needs no migration.
 */
export async function startNightlyRun(profileId: string, reason: string): Promise<{ run: NightlyRun } | { error: string }> {
  const { data, error } = await copilotDb().from('copilot_agent_runs')
    .insert({ profile_id: profileId, kind: 'nightly', agent: 'pass', input_summary: { reason } })
    .select(NIGHTLY_COLUMNS).single();
  if (error || !data) return { error: error ? describeDbError(error) : 'the run row did not come back' };
  return { run: nightlyFromRow(data as Record<string, unknown>) };
}

/** Where a running pass is. Returns the failure rather than throwing: progress is not worth stopping the pass for. */
export async function markNightlyStep(runId: string, step: NightlyStep): Promise<string | null> {
  const { error } = await copilotDb().from('copilot_agent_runs').update({ output: { step } }).eq('id', runId).eq('status', 'running');
  return error ? describeDbError(error) : null;
}

export async function finishNightlyRun(runId: string, fin: { status: 'ok' | 'error'; output?: NightlyOutput | null; error?: string | null }): Promise<string | null> {
  const { error } = await copilotDb().from('copilot_agent_runs')
    .update({ status: fin.status, output: fin.output ?? null, error: fin.error ?? null, finished_at: new Date().toISOString() })
    .eq('id', runId);
  return error ? describeDbError(error) : null;
}

/**
 * The latest pass. A read that fails returns its reason instead of null,
 * because null means "never run", and a row that says so about an account
 * that ran last night is the calm-screen failure again.
 */
export async function loadLastNightly(profileId: string): Promise<{ run: NightlyRun | null; unreadable: string | null }> {
  const { data, error } = await copilotDb().from('copilot_agent_runs').select(NIGHTLY_COLUMNS)
    .eq('profile_id', profileId).eq('kind', 'nightly')
    .order('started_at', { ascending: false }).limit(1).maybeSingle();
  if (error) return { run: null, unreadable: describeDbError(error) };
  return { run: data ? nightlyFromRow(data as Record<string, unknown>) : null, unreadable: null };
}

/* ─── The drawn plan ──────────────────────────────────────────────────────── */

/**
 * A draw of the Path's plan: a copilot_agent_runs row of kind 'roadmap', with
 * the plan in `output.roadmap` and the signature of what the person had said
 * in `input_summary`. Free-text kind, so no migration — see roadmap.ts.
 */
export async function startRoadmapRun(profileId: string, fin: { reason: string; signature: string; model: string }): Promise<{ run: RoadmapRun } | { error: string }> {
  const { data, error } = await copilotDb().from('copilot_agent_runs')
    .insert({ profile_id: profileId, kind: ROADMAP_RUN_KIND, agent: 'llm', model: fin.model, input_summary: { reason: fin.reason, signature: fin.signature } })
    .select(ROADMAP_COLUMNS).single();
  if (error || !data) return { error: error ? describeDbError(error) : 'the run row did not come back' };
  return { run: roadmapRunFromRow(data as Record<string, unknown>) };
}

export async function finishRoadmapRun(runId: string, fin: { status: 'ok' | 'error'; output?: Record<string, unknown> | null; error?: string | null }): Promise<string | null> {
  const { error } = await copilotDb().from('copilot_agent_runs')
    .update({ status: fin.status, output: fin.output ?? null, error: fin.error ?? null, finished_at: new Date().toISOString() })
    .eq('id', runId);
  return error ? describeDbError(error) : null;
}

/** How many draws are read: enough to find the two newest that produced a plan past a run of failures. */
const ROADMAP_READ = 8;

/**
 * The newest draw of any status, the newest plan, and the plan before it (for
 * what changed). A failed read is said, never returned as "no plan": that would
 * put the funnel plan back on screen and draw a fresh one over a read error.
 */
export async function loadRoadmapRuns(profileId: string): Promise<{ latest: RoadmapRun | null; current: RoadmapRun | null; previous: RoadmapRun | null; plans: RoadmapRun[]; unreadable: string | null }> {
  const { data, error } = await copilotDb().from('copilot_agent_runs').select(ROADMAP_COLUMNS)
    .eq('profile_id', profileId).eq('kind', ROADMAP_RUN_KIND)
    .order('started_at', { ascending: false }).limit(ROADMAP_READ);
  if (error) return { latest: null, current: null, previous: null, plans: [], unreadable: describeDbError(error) };
  const runs = ((data ?? []) as Record<string, unknown>[]).map(roadmapRunFromRow);
  const plans = runs.filter((r) => r.status === 'ok' && r.roadmap);
  // `plans` newest first: how many draws in a row carried a step (outlook.ts carriedSteps).
  return { latest: runs[0] ?? null, current: plans[0] ?? null, previous: plans[1] ?? null, plans, unreadable: null };
}

/**
 * Add a note to a finished draw's output — what happened after the plan saved,
 * like a call that could not follow it. Read, merged, written: the output is
 * one jsonb value and the plan inside it must survive.
 */
export async function noteRoadmapRun(runId: string, note: Record<string, unknown>): Promise<void> {
  const db = copilotDb();
  const { data, error } = await db.from('copilot_agent_runs').select('output').eq('id', runId).maybeSingle();
  if (error || !data) { console.error('[copilot/roadmap] could not read run to note it', runId, error?.message); return; }
  const output = (data.output && typeof data.output === 'object' ? data.output : {}) as Record<string, unknown>;
  const { error: werr } = await db.from('copilot_agent_runs').update({ output: { ...output, ...note } }).eq('id', runId);
  if (werr) console.error('[copilot/roadmap] could not note run', runId, werr.message);
}

/** Enough marks to cover every item of the last few plans. */
const ROADMAP_MARKS_READ = 300;

/**
 * The plan's ticks and the experiments' marks, in one read: both are events the
 * person wrote about the plan, and both are needed wherever the plan is shown.
 */
export async function loadRoadmapMarks(profileId: string): Promise<{ marks: RoadmapMark[]; experiments: ExperimentMark[]; unreadable: string | null }> {
  const { data, error } = await copilotDb().from('copilot_events').select('event_type, payload, created_at')
    .eq('profile_id', profileId).in('event_type', [ROADMAP_MARK_EVENT, EXPERIMENT_EVENT])
    .order('created_at', { ascending: false }).limit(ROADMAP_MARKS_READ);
  if (error) return { marks: [], experiments: [], unreadable: describeDbError(error) };
  const rows = (data ?? []) as Array<{ event_type: string; payload: unknown; created_at: string }>;
  return {
    marks: rows.filter((r) => r.event_type === ROADMAP_MARK_EVENT).map(markFromEvent).filter((m): m is RoadmapMark => !!m),
    experiments: rows.filter((r) => r.event_type === EXPERIMENT_EVENT).map(experimentMarkFromEvent).filter((m): m is ExperimentMark => !!m),
    unreadable: null,
  };
}

/**
 * The person trying an experiment, setting it aside or saying how it went — or,
 * with `inferred`, the app recording an offer nobody took up (invariant 5).
 * Throws, like insertRoadmapMark: a verdict that did not save must not read as saved.
 */
export async function insertExperimentMark(profileId: string, mark: Omit<ExperimentMark, 'at'>): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({
    profile_id: profileId,
    event_type: EXPERIMENT_EVENT,
    payload: { experiment: mark.id, title: mark.title, angle: mark.angle, state: mark.state, ...(mark.inferred ? { inferred: true } : {}) },
  });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/**
 * A step or milestone ticked, set aside, or put back. Throws, like insertFocus:
 * logEvent swallows its error, and a tick that did not save while the row shows
 * it done is the calm screen over a failure.
 */
export async function insertRoadmapMark(profileId: string, mark: Omit<RoadmapMark, 'at'>): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({
    profile_id: profileId,
    event_type: ROADMAP_MARK_EVENT,
    payload: { item: mark.item, title: mark.title, state: mark.state },
  });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/**
 * What the person has told it, as few words as a prompt can afford: the newest
 * notes they typed themselves. Imports and syncs are not their words.
 */
const OWN_NOTE_SOURCES = ['note', 'onboarding'];

export async function loadOwnNotes(profileId: string, limit = 12): Promise<string[]> {
  const { data, error } = await copilotDb().from('copilot_context_items').select('content, source, created_at')
    .eq('profile_id', profileId).in('source', OWN_NOTE_SOURCES)
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(`could not read your notes: ${describeDbError(error)}`);
  return ((data ?? []) as Array<{ content: string }>).map((r) => r.content.replace(/\s+/g, ' ').trim().slice(0, 400)).filter(Boolean);
}

/**
 * What the last jobs run actually did, for the empty state.
 *
 * Written on every run by runJobs, productive or not. Nothing here is load
 * bearing — a missing or unreadable row degrades to no summary and the screen
 * falls back to saying less, never to saying something wrong.
 */
export async function loadLastJobsRun(profileId: string): Promise<JobsRunSummary | null> {
  const { data, error } = await copilotDb()
    .from('copilot_events')
    .select('payload, created_at')
    .eq('profile_id', profileId).eq('event_type', 'jobs_ran')
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data?.payload) return null;
  const pl = data.payload as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    at: data.created_at as string,
    ran: n(pl.ran),
    produced: n(pl.produced),
    written: n(pl.written),
    quiet: Array.isArray(pl.quiet) ? (pl.quiet as unknown[]).filter((k): k is string => typeof k === 'string') : [],
    // Absent on every run logged before this field existed, which reads as
    // "nothing broke" — the same thing those runs already claimed.
    broke: Array.isArray(pl.broke) ? (pl.broke as unknown[]).filter((k): k is string => typeof k === 'string') : [],
  };
}

/**
 * Drop this job's other OPEN Moves, keeping only the ones just written.
 *
 * See Job.supersedes. Open only — a Move the user marked done or dismissed is
 * their record and is never touched. Delete rather than status change, because
 * every status this table has is an answer the user gave, and a superseded card
 * was never seen.
 */
export async function supersedeMoves(profileId: string, job: string, keep: string[]): Promise<void> {
  if (!keep.length) return;
  const db = copilotDb();
  // Read the ids first, then delete by id.
  //
  // The obvious version is one statement with a `not in` filter, and it is the
  // wrong shape for a DELETE: the exclusion list is a hand-built PostgREST
  // string, and an external_id carrying a comma or a quote would change what the
  // filter means rather than fail — on a delete, that removes the rows it was
  // supposed to protect. Selecting first costs one round trip and cannot
  // misfire, because the ids are compared here in TypeScript.
  const { data, error } = await db.from('copilot_moves')
    .select('id, external_id')
    .eq('profile_id', profileId).eq('job', job).eq('status', 'open');
  if (error || !data?.length) return;

  const keeping = new Set(keep);
  const stale = (data as Array<{ id: string; external_id: string }>)
    .filter((r) => !keeping.has(r.external_id))
    .map((r) => r.id);
  if (!stale.length) return;

  const del = await db.from('copilot_moves').delete()
    .eq('profile_id', profileId).eq('status', 'open').in('id', stale);
  // Never fatal: a failure here leaves a duplicate card on the screen, which is
  // the state this improves on rather than one it must guarantee.
  if (del.error) console.error(`[copilot/jobs] superseding ${job} failed:`, del.error.message);
}

// — capture: what the app saw, and what it was told —

/**
 * Record that a deep link was opened. Never sets `sent`.
 *
 * Opening is evidence, not proof, and the distinction is invariant 2: the app
 * observed a tap, it did not observe a message going out. What it buys is the
 * ability to ask one question about five messages instead of hoping for five
 * separate confirmations.
 */
export async function markOpened(profileId: string, actionId: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_executions')
    .update({ opened_at: new Date().toISOString() })
    .eq('profile_id', profileId).eq('action_id', actionId)
    .in('approval_state', ['needs_approval', 'approved', 'failed']);
  // `opened_at` ships in 20260913_copilot_capture.sql. Until it is applied this
  // is a no-op and the app behaves exactly as it did before — a missing column
  // must never be the reason a tap fails.
  if (error) console.error('[copilot] markOpened skipped:', error.message);
}

/** "That one did not go." Forgets the tap; the draft stays in the queue. */
export async function clearOpened(profileId: string, actionId: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_executions')
    .update({ opened_at: null })
    .eq('profile_id', profileId).eq('action_id', actionId);
  if (error) console.error('[copilot] clearOpened skipped:', error.message);
}

/** Drafts opened and not yet confirmed sent, with who they were for. */
export async function loadOpenedDrafts(profileId: string): Promise<Array<OpenedDraft & { sent: boolean }>> {
  const { data, error } = await copilotDb().from('copilot_executions')
    .select('action_id, opened_at, channel, approval_state, opportunity_id')
    .eq('profile_id', profileId).not('opened_at', 'is', null)
    .order('opened_at', { ascending: true }).limit(40);
  if (error || !data?.length) return [];
  const rows = data as Array<{ action_id: string | null; opened_at: string; channel: string; approval_state: string; opportunity_id: string | null }>;

  const oppIds = [...new Set(rows.map((r) => r.opportunity_id).filter((id): id is string => !!id))];
  const titles = new Map<string, string>();
  if (oppIds.length) {
    const { data: opps } = await copilotDb().from('copilot_opportunities').select('id, title, contact').in('id', oppIds);
    for (const o of (opps ?? []) as Array<{ id: string; title: string; contact: Opportunity['contact'] }>) {
      titles.set(o.id, o.contact?.name || o.title);
    }
  }
  return rows
    .filter((r): r is typeof r & { action_id: string } => !!r.action_id)
    .map((r) => ({
      id: r.action_id,
      who: (r.opportunity_id && titles.get(r.opportunity_id)) || 'someone',
      openedAt: r.opened_at,
      channel: r.channel,
      sent: r.approval_state === 'sent',
    }));
}

/** Replies with no won/lost recorded against the same business. */
export async function loadUnresolvedReplies(profileId: string): Promise<Array<UnresolvedReply & { resolved: boolean }>> {
  const db = copilotDb();
  const { data, error } = await db.from('copilot_outcomes')
    .select('kind, occurred_at, opportunity_id')
    .eq('profile_id', profileId).in('kind', ['reply', 'meeting', 'proposal', 'won', 'lost'])
    .order('occurred_at', { ascending: false }).limit(120);
  if (error || !data?.length) return [];
  const rows = data as Array<{ kind: string; occurred_at: string; opportunity_id: string | null }>;

  // Terminal per business, not per outcome: a won recorded anywhere against this
  // opportunity closes every earlier reply from it.
  const closed = new Set(rows.filter((r) => r.kind === 'won' || r.kind === 'lost').map((r) => r.opportunity_id));
  const first = new Map<string, string>();
  for (const r of rows) {
    if (!r.opportunity_id || r.kind === 'won' || r.kind === 'lost') continue;
    // Rows arrive newest first, so the last write is the OLDEST reply, which is
    // the one worth asking about.
    first.set(r.opportunity_id, r.occurred_at);
  }

  const ids = [...first.keys()];
  if (!ids.length) return [];
  const { data: opps } = await db.from('copilot_opportunities').select('id, title, contact').in('id', ids);
  const titles = new Map<string, string>();
  for (const o of (opps ?? []) as Array<{ id: string; title: string; contact: Opportunity['contact'] }>) {
    titles.set(o.id, o.contact?.name || o.title);
  }
  return ids.map((id) => ({
    opportunityId: id,
    who: titles.get(id) ?? 'a match',
    repliedAt: first.get(id) as string,
    resolved: closed.has(id),
  }));
}

// — obligations —

const OBLIGATION_COLS = 'id, direction, counterparty, amount, currency, due_on, status, note, settled_at, created_at';

/** Open money, both directions, at what is left of it. Empty on any error: the table is hand-migrated. */
export async function loadObligations(profileId: string): Promise<Obligation[]> {
  try { return (await loadOwed(profileId)).rows; }
  catch (e) { console.error('[copilot] debts unread, so nothing here counts them; the Money tab says why:', e); return []; }
}

/** Everything on file, settled included — the settled ones make a forecast credible. */
export async function loadAllObligations(profileId: string): Promise<Obligation[]> {
  const { data, error } = await copilotDb().from('copilot_obligations')
    .select(OBLIGATION_COLS)
    .eq('profile_id', profileId)
    .order('due_on', { ascending: true, nullsFirst: false }).limit(120);
  if (error) return [];
  return (data ?? []) as unknown as Obligation[];
}

export async function saveObligation(profileId: string, patch: {
  id?: string; direction?: ObligationDirection; counterparty?: string; amount?: number;
  currency?: string | null; due_on?: string; status?: ObligationStatus; note?: string | null;
}): Promise<Obligation | null> {
  const db = copilotDb();
  if (patch.id) {
    const row: Record<string, unknown> = {};
    for (const k of ['direction', 'counterparty', 'amount', 'currency', 'due_on', 'status', 'note'] as const) {
      if (patch[k] !== undefined) row[k] = patch[k];
    }
    // A settled row keeps its date: when it was paid is what makes the next
    // forecast checkable rather than a story about the future.
    if (patch.status === 'settled') row.settled_at = new Date().toISOString();
    if (patch.status === 'open') row.settled_at = null;
    const { data, error } = await db.from('copilot_obligations').update(row)
      .eq('profile_id', profileId).eq('id', patch.id).select(OBLIGATION_COLS).maybeSingle();
    if (error) throw error;
    return (data as unknown as Obligation) ?? null;
  }
  if (!patch.counterparty || !patch.amount || !patch.due_on) return null;
  const { data, error } = await db.from('copilot_obligations').insert({
    profile_id: profileId,
    direction: patch.direction ?? 'in',
    counterparty: patch.counterparty.slice(0, 120),
    amount: patch.amount,
    currency: patch.currency ?? null,
    due_on: patch.due_on,
    note: patch.note?.slice(0, 300) ?? null,
  }).select(OBLIGATION_COLS).maybeSingle();
  if (error) throw error;
  await logEvent(profileId, 'obligation_added', { direction: patch.direction ?? 'in', amount: patch.amount });
  return (data as unknown as Obligation) ?? null;
}

export async function deleteObligation(profileId: string, id: string): Promise<void> {
  await copilotDb().from('copilot_obligations').delete().eq('profile_id', profileId).eq('id', id);
}

/* ─── The working file ────────────────────────────────────────────────────── */
//
// What the app knows about this business rather than what it can guess. See
// lib/copilot/working.ts for why there are exactly two sources and no third, and
// supabase/migrations/20260917_copilot_working.sql for the schema. Every read
// returns empty on error: the table ships in a hand-applied migration, so until
// somebody runs it the sheet reads as an empty file and every prompt gets the
// same five strings it gets today.

const WORKING_COLS = 'id, section, body, source, evidence, status, observed_key, created_at, updated_at, confirmed_at';

export async function loadWorking(profileId: string, limit = 80): Promise<WorkingEntry[]> {
  const { data, error } = await copilotDb().from('copilot_working').select(WORKING_COLS)
    .eq('profile_id', profileId).order('created_at', { ascending: true }).limit(limit);
  if (error) return [];
  return (data ?? []) as unknown as WorkingEntry[];
}

export async function saveWorkingEntry(profileId: string, patch: {
  id?: string; section?: WorkingSection; body?: string; status?: WorkingStatus;
}): Promise<WorkingEntry | null> {
  const db = copilotDb();
  if (patch.id) {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.body !== undefined) row.body = patch.body.slice(0, BODY_MAX);
    if (patch.status !== undefined) {
      row.status = patch.status;
      // Confirming is the moment a reading becomes something the app believes,
      // and the timestamp is the only record that the user ever saw it.
      if (patch.status === 'live') row.confirmed_at = new Date().toISOString();
    }
    const { data, error } = await db.from('copilot_working').update(row)
      .eq('profile_id', profileId).eq('id', patch.id).select(WORKING_COLS).maybeSingle();
    if (error) throw error;
    return (data as unknown as WorkingEntry) ?? null;
  }

  if (!patch.section || !patch.body?.trim()) return null;
  const existing = await loadWorking(profileId);
  if (existing.filter((e) => e.section === patch.section && e.status === 'live').length >= MAX_PER_SECTION) {
    throw new Error(`That section holds ${MAX_PER_SECTION} lines. Edit one instead.`);
  }
  const { data, error } = await db.from('copilot_working').insert({
    profile_id: profileId,
    section: patch.section,
    body: patch.body.trim().slice(0, BODY_MAX),
    // Anything written through this path is the user's own statement, which is
    // why it needs no evidence and goes straight to live.
    source: 'you',
    status: 'live',
    confirmed_at: new Date().toISOString(),
  }).select(WORKING_COLS).maybeSingle();
  if (error) throw error;
  await logEvent(profileId, 'working_written', { section: patch.section });
  return (data as unknown as WorkingEntry) ?? null;
}

/**
 * "Stop suggesting this." Not "not today".
 *
 * A refusal decays and expires after REFUSAL_WINDOW decisions, which is right
 * for a mood and wrong for a conclusion. Somebody who has sent forty-four
 * openers, got nothing, and decided outreach is no longer their leverage should
 * not be asked again in ten days — and until this existed, that is exactly what
 * happened, on a loop, which is the single loudest complaint this product has
 * had about itself.
 *
 * Written into the working file's `refuse` section rather than a table of its
 * own, because that section already means "what you will not do". The user can
 * see every stand-down in one place and lift one by deleting the line, and the
 * prose reaches the brief, the per-source judge and any commissioned worker
 * through workingBrief — so the whole product hears it, not only the ranker.
 */
export async function standDownTopic(profileId: string, topic: string, phrase: string): Promise<void> {
  const key = `${STAND_DOWN_KEY}${topic}`;
  const { error } = await copilotDb().from('copilot_working').upsert({
    profile_id: profileId,
    section: 'refuse',
    body: `Stop suggesting ${phrase}. I have decided this is not where my time goes.`,
    // The user's own decision, so it is live immediately and needs no evidence —
    // they are the evidence. Same rule as anything else they type.
    source: 'you',
    status: 'live',
    observed_key: key,
    confirmed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'profile_id,observed_key' });
  if (error) throw error;
  await logEvent(profileId, 'stood_down', { topic });
}

/** Every job this profile has told the app to stop suggesting. */
export async function loadStandingRefusals(profileId: string): Promise<Set<string>> {
  // Never fatal: a missing working table must cost a bar, not the whole brief.
  return standingRefusals(await loadWorking(profileId).catch(() => []));
}

export async function deleteWorkingEntry(profileId: string, id: string): Promise<void> {
  await copilotDb().from('copilot_working').delete().eq('profile_id', profileId).eq('id', id);
}

/**
 * Write tonight's readings as proposals.
 *
 * Upserted on (profile_id, observed_key), so the nightly pass recomputing "3 of
 * your 4 replies came from resorts" updates one row rather than stacking the
 * same sentence every night until the sheet is unreadable.
 *
 * Never fatal. A failure here costs a proposal; it must not take down the run
 * that produced it, and an unapplied migration lands in exactly this branch.
 */
export async function proposeObserved(profileId: string, write: ObservedWrite): Promise<number> {
  const db = copilotDb();
  const now = new Date().toISOString();
  let written = 0;

  if (write.propose.length) {
    const { error } = await db.from('copilot_working').upsert(
      write.propose.map((d) => ({
        profile_id: profileId,
        section: d.section,
        body: d.body.slice(0, BODY_MAX),
        evidence: d.evidence.slice(0, EVIDENCE_MAX),
        source: 'observed',
        status: 'proposed',
        observed_key: d.observed_key,
        updated_at: now,
      })),
      { onConflict: 'profile_id,observed_key' },
    );
    if (error) console.error('[copilot/working] could not write proposals:', error.message);
    else written += write.propose.length;
  }

  // A reading the user already confirmed, whose number has moved. Body and
  // evidence only: touching status here is what demoted a confirmed line back
  // to 'proposed' every night, and touching confirmed_at would lose the record
  // that they ever saw it. Updated by key rather than upserted so a row that
  // somehow does not exist is a no-op instead of a new proposal.
  for (const d of write.refresh) {
    const { error } = await db.from('copilot_working')
      .update({ body: d.body.slice(0, BODY_MAX), evidence: d.evidence.slice(0, EVIDENCE_MAX), updated_at: now })
      .eq('profile_id', profileId).eq('observed_key', d.observed_key).eq('status', 'live');
    if (error) console.error('[copilot/working] could not refresh a reading:', error.message);
    else written += 1;
  }

  return written;
}

/* ─── Commissions ─────────────────────────────────────────────────────────── */
//
// Work the app owns, as opposed to work it suggests. See lib/copilot/commission.ts
// for why this layer exists and supabase/migrations/20260916_copilot_commissions.sql
// for the schema. Every read here returns empty on error: the tables ship in a
// hand-applied migration, so until somebody runs it the thread reads as "nothing
// commissioned yet", which is also what a new account sees.

const COMMISSION_COLS = 'id, goal_id, objective, why, authority, budget_minutes, status, plan, created_at, approved_at, last_run_at, closed_at, outcome, seen_at';
const COMMISSION_EVENT_COLS = 'id, commission_id, kind, step, summary, artifact, at';

/**
 * Every live mandate, plus recent history.
 *
 * Two reads rather than one ordered read, because the single version claimed
 * "anything still live first" in a comment and then ordered by created_at
 * alone. A commission approved in week one and still running dropped out of the
 * window as soon as a dozen newer ones existed: its card vanished from Now,
 * dueCommissions stopped dispatching it, and the worker's POST to its own
 * result socket 404'd. Live rows are bounded by MAX_ACTIVE_COMMISSIONS, so
 * taking all of them costs nothing and cannot truncate.
 */
export async function loadCommissions(profileId: string, historyLimit = 12): Promise<Commission[]> {
  const db = copilotDb();
  const rows = (r: { data: unknown; error: unknown }) =>
    (r.error ? [] : ((r.data ?? []) as unknown as Commission[])).map((c) => ({ ...c, plan: Array.isArray(c.plan) ? c.plan : [] }));

  const [live, closed] = await Promise.all([
    db.from('copilot_commissions').select(COMMISSION_COLS).eq('profile_id', profileId)
      .in('status', ['draft', 'active', 'blocked']).order('created_at', { ascending: false }),
    db.from('copilot_commissions').select(COMMISSION_COLS).eq('profile_id', profileId)
      .in('status', ['done', 'stopped']).order('closed_at', { ascending: false, nullsFirst: false }).limit(historyLimit),
  ]);
  return [...rows(live), ...rows(closed)];
}

/**
 * Recent events, PER commission.
 *
 * One query with a global limit was wrong in a way that only showed up in week
 * two: three mandates posting up to MAX_EVENTS_PER_POST a night pass 200 events
 * in about four nights, and the newest-first window then belonged entirely to
 * whichever one was busiest. A commission blocked a week earlier came back with
 * no events at all — its ask stopped rendering, its card read "nothing back
 * yet", and blockedMove returned null so the deck never asked the question
 * again. Blocked forever, with no visible reason.
 *
 * Per-id queries in parallel: bounded by the live cap plus the history page, so
 * a handful of small indexed reads rather than one big one.
 */
export const EVENTS_PER_COMMISSION = 40;

export async function loadCommissionEvents(
  profileId: string,
  commissionIds: string[],
  perCommission = EVENTS_PER_COMMISSION,
  /**
   * Strict: a failed read throws rather than reading as no events. The home
   * keeps the lenient read (one project's log must not blank the screen); a
   * sheet that reads one log has nothing else to show, and an empty one would
   * say the project did nothing (invariant 13).
   */
  opts: { strict?: boolean } = {},
): Promise<CommissionEvent[]> {
  if (!commissionIds.length) return [];
  const db = copilotDb();
  const pages = await Promise.all(commissionIds.map((id) =>
    db.from('copilot_commission_events').select(COMMISSION_EVENT_COLS)
      .eq('profile_id', profileId).eq('commission_id', id)
      .order('at', { ascending: false }).limit(perCommission)
      .then((r) => {
        if (r.error && opts.strict) throw new Error(describeDbError(r.error, 'Could not read what it did.'));
        return r.error ? [] : ((r.data ?? []) as unknown as CommissionEvent[]);
      })));
  return pages.flat();
}

/** Rows of output Work's Built reads: enough for a dozen closed projects with a handful of links each. */
export const BUILT_OUTPUTS = 80;

/**
 * Every event a project posted with something attached — a link, a document,
 * a list — across every project, live or closed, newest first. The per-project
 * read above loads only live ones, so what a finished project produced was in
 * its own sheet and nowhere else, and "5 finished" was all Work could say about
 * it. Built counts these per closed project.
 *
 * Never throws. A failed read is `unreadable`, said on Work beside the projects
 * it could not count rather than shown as nothing built (invariant 13).
 */
export async function loadBuiltOutputs(profileId: string): Promise<{ rows: Array<{ commission_id: string; at: string }>; unreadable: string | null }> {
  try {
    const { data, error } = await copilotDb().from('copilot_commission_events')
      .select('commission_id, at')
      .eq('profile_id', profileId).not('artifact', 'is', null)
      .order('at', { ascending: false }).limit(BUILT_OUTPUTS);
    if (error) return { rows: [], unreadable: error.message };
    return { rows: (data ?? []) as Array<{ commission_id: string; at: string }>, unreadable: null };
  } catch (e) {
    return { rows: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** Lab events read per load: years of bets, a few hundred conversations and the counts logged for them. */
export const LAB_EVENT_LIMIT = 800;

/**
 * The shelf's own window: kept tests, the ones taken off, and the bets that name
 * one. Kept tests wait for weeks, and inside LAB_EVENT_LIMIT of every lab event a
 * daily count and a few conversations would push one out of view with nothing
 * said. A window of these three kinds alone can only lose an entry, never bring a
 * finished one back: its start or take-off is always newer than its keeping.
 */
export const SHELF_EVENT_LIMIT = 300;
/** Asks for ideas and their failures read per load: enough for the newest of each part, and a few over. */
export const IDEA_RUN_EVENT_LIMIT = 20;
/** A plan's runs read per load: a fortnight of a few steps a night, and the starts between. */
export const PLAN_RUN_EVENT_LIMIT = 60;

/**
 * The Lab's events — bets, call-offs, conversations, checkpoints — newest
 * first, and the shelf's rows read on their own (`shelfRows`). Never throws: a
 * failed read is `unreadable`, said on the Lab rather than shown as a Lab with
 * nothing in it (invariant 13).
 */
export async function loadLabEvents(profileId: string): Promise<{ rows: LabEventRow[]; shelfRows: LabEventRow[]; runRows: LabEventRow[]; planRunRows: LabEventRow[]; unreadable: string | null }> {
  try {
    const read = (kinds: readonly string[], limit: number) => copilotDb().from('copilot_events')
      .select('id, event_type, payload, created_at')
      .eq('profile_id', profileId).in('event_type', [...kinds])
      .order('created_at', { ascending: false }).limit(limit);
    const [all, shelf, runs, plan] = await Promise.all([
      read(LAB_EVENTS, LAB_EVENT_LIMIT),
      read([LAB_SHELF, LAB_SHELF_GONE, LAB_BET], SHELF_EVENT_LIMIT),
      read([LAB_IDEAS_ASKED, LAB_IDEAS_FAILED], IDEA_RUN_EVENT_LIMIT),
      read([LAB_PLAN_RUN], PLAN_RUN_EVENT_LIMIT),
    ]);
    const failed = all.error ?? shelf.error ?? runs.error ?? plan.error;
    if (failed) return { rows: [], shelfRows: [], runRows: [], planRunRows: [], unreadable: failed.message };
    return {
      rows: (all.data ?? []) as LabEventRow[], shelfRows: (shelf.data ?? []) as LabEventRow[],
      runRows: (runs.data ?? []) as LabEventRow[], planRunRows: (plan.data ?? []) as LabEventRow[], unreadable: null,
    };
  } catch (e) {
    return { rows: [], shelfRows: [], runRows: [], planRunRows: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * A crew step of the running bet's plan started, finished or failed (planrun.ts):
 * the rows the bet card reads the crew's work from. Throws with a reason.
 */
export async function insertPlanRun(profileId: string, payload: { bet: string; step: PlanKind; state: PlanRunState; why?: string | null; ref?: string | null }): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({
    profile_id: profileId, event_type: LAB_PLAN_RUN,
    payload: { bet: payload.bet, step: payload.step, state: payload.state, why: payload.why?.slice(0, PLAN_WHY_MAX) ?? null, ref: payload.ref ?? null },
  });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/**
 * The plans' runs alone — what the Engine polls while the crew starts a bet's
 * steps in the background. Throws: a poller that cannot read says so rather than
 * reading "done".
 */
export async function loadPlanRuns(profileId: string): Promise<PlanRun[]> {
  const { data, error } = await copilotDb().from('copilot_events')
    .select('id, event_type, payload, created_at')
    .eq('profile_id', profileId).eq('event_type', LAB_PLAN_RUN)
    .order('created_at', { ascending: false }).limit(PLAN_RUN_EVENT_LIMIT);
  if (error) throw new Error(describeDbError(error, 'Could not read what your crew is doing.'));
  return planRunsOf((data ?? []) as LabEventRow[]);
}

/* ─── Your page, online (livepage.ts) ──────────────────────────────────────── */

/** Going online and offline: a handful a month, so this reaches back as far as anyone will look. */
export const PAGE_STATE_LIMIT = 40;

/** The rows that say which page is online. Throws: a page route that cannot read them answers with an error, not a page. */
export async function loadPageState(profileId: string): Promise<PageEventRow[]> {
  const { data, error } = await copilotDb().from('copilot_events')
    .select('id, event_type, payload, created_at')
    .eq('profile_id', profileId).in('event_type', [...PAGE_STATE_EVENTS])
    .order('created_at', { ascending: false }).limit(PAGE_STATE_LIMIT);
  if (error) throw new Error(describeDbError(error, 'Could not read your page.'));
  return (data ?? []) as PageEventRow[];
}

/**
 * The page as the home payload carries it: what is online, its address, and
 * every open and tap on the person's day. Never throws; a failed read is said on
 * the page's sheet and its row, never drawn as a page nobody opened (invariant 13).
 */
export async function loadPage(profileId: string, timezone: string): Promise<PageHome> {
  const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || '').trim();
  let code: string | null = null;
  try { code = pageCode(profileId, pageKey()); } catch { code = null; }
  const url = code && origin ? pageUrl(origin, code) : null;
  const path = code ? `/p/${code}` : null;
  try {
    const [state, hits] = await Promise.all([
      loadPageState(profileId),
      copilotDb().from('copilot_events').select('id, event_type, payload, created_at')
        .eq('profile_id', profileId).in('event_type', [...PAGE_HIT_EVENTS])
        .order('created_at', { ascending: false }).limit(PAGE_HITS_KEPT),
    ]);
    if (hits.error) throw new Error(describeDbError(hits.error, 'Could not read who opened your page.'));
    const read = pageHitsOf((hits.data ?? []) as PageEventRow[], (iso) => dayIn(iso, timezone));
    return { live: livePageOf(state), lastAsk: lastAskOf(state), url, path, hits: read.hits, capped: read.capped, unreadable: null };
  } catch (e) {
    return { live: null, url, path, hits: [], capped: null, unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** Online, offline, an open or a tap, or the hour counting stopped. Throws with a reason the route can say. */
export async function insertPageEvent(profileId: string, type: string, payload: Record<string, unknown>): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/* ─── What a pivot on who buys left behind (era.ts pivotLeft) ─────────────── */

export const PIVOT_SET_ASIDE = 'pivot_set_aside';
export const PIVOT_KEPT = 'pivot_kept';

/** The pivot day last answered — set aside or kept — or null. Never throws: unread, the card asks again, which a tap answers. */
export async function loadPivotAnswer(profileId: string): Promise<string | null> {
  try {
    const { data } = await copilotDb().from('copilot_events').select('payload')
      .eq('profile_id', profileId).in('event_type', [PIVOT_SET_ASIDE, PIVOT_KEPT])
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    const day = (data?.payload as { pivot?: unknown } | null)?.pivot;
    return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
  } catch {
    return null;
  }
}

/**
 * What a pivot on who buys left behind, set aside at the person's tap: the
 * drafts to businesses found for the old buyers are cancelled, the businesses
 * leave Swipe and the pool (dismissed — a status, nothing deleted), and the
 * segments typed before the pivot stop being searched. What was sent and what
 * came back stays: a business already written to is history, not a lead.
 * Throws with a reason the route can say.
 */
export async function setAsidePivot(profileId: string, day: string): Promise<{ businesses: number; drafts: number; segments: string[] }> {
  const db = copilotDb();
  const profile = await getProfile(profileId);
  if (!profile) throw new Error('Not found');
  const segments = profile.target_segments;
  const { data, error } = await db.from('copilot_opportunities').select('id, data, status, source, source_kind, reason, title, created_at')
    .eq('profile_id', profileId).eq('source_kind', 'sourced').in('status', ['new', 'saved']);
  if (error) throw new Error(describeDbError(error, 'Could not read the businesses found for you.'));
  const rows = (data ?? []) as Array<DiagnoseInput['opportunities'][number] & { created_at: string }>;
  const ids = foundForOld(rows.map((o) => ({ id: o.id, day: dayIn(o.created_at, profile.timezone), segment: segmentOf(o, segments) })), day, segments);
  let drafts = 0;
  // In slices: a long list of ids in one filter is a long address, and the pool can hold hundreds.
  for (let n = 0; n < ids.length; n += 100) {
    const slice = ids.slice(n, n + 100);
    drafts += (await cancelOpenDrafts(profileId, { reason: 'pivot', opportunityIds: slice })).cancelled;
    const { error: e } = await db.from('copilot_opportunities').update({ status: 'dismissed' }).in('id', slice).eq('profile_id', profileId);
    if (e) throw new Error(describeDbError(e, 'Could not set those businesses aside.'));
  }
  if (segments.length) {
    const { error: e } = await db.from('copilot_profiles').update({ target_segments: [] }).eq('id', profileId);
    if (e) throw new Error(describeDbError(e, 'Could not stop the old searches.'));
    await logEvent(profileId, 'targeting_updated', { target_segments: [], why: 'pivot' });
  }
  await insertPivotAnswer(profileId, PIVOT_SET_ASIDE, { pivot: day, businesses: ids.length, drafts, segments });
  return { businesses: ids.length, drafts, segments };
}

/**
 * The answer, kept: set aside or kept, for this pivot. Throws — an answer that
 * did not save would ask again on the next load as if it had never been given.
 */
export async function insertPivotAnswer(profileId: string, type: typeof PIVOT_SET_ASIDE | typeof PIVOT_KEPT, payload: Record<string, unknown>): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/** Searches a bet's people came from, and the posts set aside: a handful a fortnight, so this reaches back months. */
export const VOICE_EVENT_LIMIT = 120;

/**
 * The posts found for bets and the ones set aside (voices.ts). Never throws: a
 * failed read is said on the bet, never drawn as nobody found (invariant 13).
 */
export async function loadVoices(profileId: string): Promise<VoicesHome> {
  try {
    const { data, error } = await copilotDb().from('copilot_events')
      .select('id, event_type, payload, created_at')
      .eq('profile_id', profileId).in('event_type', [...VOICE_EVENTS])
      .order('created_at', { ascending: false }).limit(VOICE_EVENT_LIMIT);
    if (error) return { searches: [], gone: [], unreadable: describeDbError(error, 'Could not read the people found for your bets.') };
    return { ...voicesFromEvents((data ?? []) as VoiceEventRow[]), unreadable: null };
  } catch (e) {
    return { searches: [], gone: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** A search for a bet's people, or a post set aside. Throws with a reason the route can say. */
export async function insertVoiceEvent(profileId: string, type: (typeof VOICE_EVENTS)[number], payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
  return String((data as { id: number | string }).id);
}

/**
 * Per part, an ask for ideas still being written or failed — the one read the
 * Proof tab polls while ideas are written in the background, so it is the
 * newest sets, asks and failures only, not the whole Lab. Throws: a poller that
 * cannot read says so rather than reading "done".
 */
export async function loadIdeaRuns(profileId: string): Promise<Partial<Record<LinkKey, IdeaRunRow>>> {
  const { data, error } = await copilotDb().from('copilot_events')
    .select('id, event_type, payload, created_at')
    .eq('profile_id', profileId).in('event_type', [LAB_IDEAS, LAB_IDEAS_ASKED, LAB_IDEAS_FAILED])
    .order('created_at', { ascending: false }).limit(IDEA_RUN_EVENT_LIMIT);
  if (error) throw new Error(describeDbError(error, 'Could not read your ideas.'));
  return ideaRunsOf((data ?? []) as LabEventRow[]);
}

/** An ask for ideas, or why it failed: the rows Proof reads the writing from. Throws with a reason the route can say. */
export async function insertIdeaRun(profileId: string, type: typeof LAB_IDEAS_ASKED | typeof LAB_IDEAS_FAILED, payload: { part: LinkKey; error?: string }): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload });
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
}

/**
 * One Lab event, written as it was validated (lab.ts). Throws with a reason the
 * route can say. Returns the row's id, so a write that has to be read back — a
 * bet opened twice by one tap (lab.ts openRace) — can tell which one it wrote.
 */
export async function insertLabEvent(profileId: string, type: (typeof LAB_EVENTS)[number], payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
  return String((data as { id: number | string }).id);
}

/**
 * Withdraw a bet this request opened and then found was the second of two that
 * raced (lab.ts openRace). Only a bet, only this profile's, only by its id. A
 * delete that matched nothing throws: the person would otherwise be told one bet
 * runs while two do.
 */
export async function withdrawLabBet(profileId: string, id: string): Promise<void> {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Not a bet.');
  const { data, error } = await copilotDb().from('copilot_events').delete()
    .eq('profile_id', profileId).eq('event_type', LAB_BET).eq('id', n).select('id');
  if (error) throw new Error(describeDbError(error, 'A second bet was opened by the same tap and could not be withdrawn. Call one of them off.'));
  if (!data?.length) throw new Error('A second bet was opened by the same tap and could not be found to withdraw. Call one of them off.');
}

/**
 * Remove one logged conversation. Only a conversation, only this profile's —
 * the events table holds everything else too. A delete that matched nothing
 * says so: "Removed" over a row still there is a calm screen over a failure.
 */
export async function deleteLabTalk(profileId: string, id: string): Promise<void> {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Not a logged conversation.');
  const { data, error } = await copilotDb().from('copilot_events').delete()
    .eq('profile_id', profileId).eq('event_type', LAB_TALK).eq('id', n).select('id');
  if (error) throw new Error(describeDbError(error, 'Could not remove that.'));
  if (!data?.length) throw new Error('That conversation was not found. It may already be gone.');
}

/**
 * The plan's experiments a bet has settled, written as their verdicts before
 * the plan is drawn again, so the planner hears what the rows said rather than
 * a tap (lab.ts experimentVerdicts). The rows are the ones the bets are read
 * against on every load. Throws; the draw calls it and goes on without it.
 */
export async function settleBetExperiments(profileId: string, timezone: string): Promise<number> {
  const [events, diag, commissions, marks] = await Promise.all([
    loadLabEvents(profileId),
    loadDiagnosisRows(profileId),
    loadCommissions(profileId),
    loadRoadmapMarks(profileId),
  ]);
  if (events.unreadable) throw new Error(`bets unreadable: ${events.unreadable}`);
  if (marks.unreadable) throw new Error(`experiment marks unreadable: ${marks.unreadable}`);
  const lab = labHome({
    events: events.rows, unreadable: null, timezone, today: todayIso(timezone),
    sends: diag.executions.filter((e) => e.approval_state === 'sent').map((e) => e.sent_at),
    outcomes: diag.outcomes,
    finished: commissions.filter((c) => c.status === 'done').map((c) => c.closed_at),
  });
  const verdicts = experimentVerdicts(lab.bets, marks.experiments);
  for (const v of verdicts) await insertExperimentMark(profileId, { id: v.id, title: v.title, angle: null, state: v.state });
  return verdicts.length;
}

/** Remove one logged count. Only a count, only this profile's; a delete that matched nothing says so. */
export async function deleteLabTally(profileId: string, id: string): Promise<void> {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Not a logged count.');
  const { data, error } = await copilotDb().from('copilot_events').delete()
    .eq('profile_id', profileId).eq('event_type', LAB_COUNT).eq('id', n).select('id');
  if (error) throw new Error(describeDbError(error, 'Could not remove that.'));
  if (!data?.length) throw new Error('That count was not found. It may already be gone.');
}

/** Asset events read per load: every version of every asset, for years. */
export const ASSET_EVENT_LIMIT = 600;

/**
 * The assets' events — versions, put-aways and returns. Never throws: a failed
 * read is `unreadable`, said on Proof rather than shown as a business with
 * nothing built (invariant 13).
 */
export async function loadAssetEvents(profileId: string): Promise<{ rows: AssetEventRow[]; unreadable: string | null }> {
  try {
    const { data, error } = await copilotDb().from('copilot_events')
      .select('id, event_type, payload, created_at')
      .eq('profile_id', profileId).in('event_type', [...ASSET_EVENTS])
      .order('created_at', { ascending: false }).limit(ASSET_EVENT_LIMIT);
    if (error) return { rows: [], unreadable: error.message };
    return { rows: (data ?? []) as AssetEventRow[], unreadable: null };
  } catch (e) {
    return { rows: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** One asset event, as validated (assets.ts). Throws with a reason the route can say. Returns the new row's id. */
export async function insertAssetEvent(profileId: string, type: (typeof ASSET_EVENTS)[number], payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: type, payload }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not save that.'));
  return String((data as { id: number | string }).id);
}

export async function createCommission(profileId: string, input: {
  objective: string; why?: string | null; goal_id?: string | null;
  authority?: Authority; budget_minutes?: number; plan?: CommissionStep[];
  /** The person's day, for what has lapsed (commission.ts lapsedOn). Absent: today in UTC, a day out at most. */
  today?: string;
  /** For the running bet: the projects already tied to it, so it keeps its own slot (roomForProject). */
  forBet?: readonly string[];
}): Promise<Commission | null> {
  // Drafts count. The first version filtered to active|blocked, so five
  // commissions could be written in a row — every one of them passed a check
  // that could not see the other four — and then approved one by one past a cap
  // approveCommission did not enforce at all. A project waiting on a day that
  // has passed does not, and the running bet keeps a slot of its own.
  const all = await loadCommissions(profileId);
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  // Three mandates is a person with three priorities; eight is a person with
  // none, and the whole product is an argument against that.
  if (!roomForProject(all, today, input.forBet)) {
    const held = all.filter((c) => takesASlot(c, today)).length;
    throw new Error(`You have ${held} things on the go. Finish or stop one first.`);
  }
  const { data, error } = await copilotDb().from('copilot_commissions').insert({
    profile_id: profileId,
    objective: input.objective.slice(0, OBJECTIVE_MAX),
    why: input.why?.slice(0, WHY_MAX) || null,
    goal_id: input.goal_id || null,
    authority: input.authority ?? 'read',
    budget_minutes: Math.min(MAX_BUDGET_MINUTES, Math.max(MIN_BUDGET_MINUTES, input.budget_minutes ?? 60)),
    // Created as a draft, always. Authority is granted in a second, deliberate
    // act — the approve button is the entire point of this layer, and a
    // commission that begins approved has quietly removed it.
    status: 'draft',
    // Held to the ring however it was written — by the person, a proposal, a
    // plan step or a repeat: a step this mandate cannot do by itself is drawn as
    // the person's from the start (contract.ts guardPlan).
    plan: guardPlan(input.plan ?? [], input.authority ?? 'read'),
  }).select(COMMISSION_COLS).maybeSingle();
  if (error) throw error;
  await logEvent(profileId, 'commission_created', { objective: input.objective.slice(0, 80), authority: input.authority ?? 'read' });
  return (data as unknown as Commission) ?? null;
}

/**
 * Grant authority. The one write in this file the user has to make by hand.
 *
 * Only a draft can be approved: re-approving a running commission would reset
 * approved_at and lose when the mandate was actually granted, which is the one
 * timestamp that matters if anybody ever asks what the app was allowed to do.
 */
export async function approveCommission(profileId: string, id: string, opts: { today?: string; forBet?: readonly string[] } = {}): Promise<Commission | null> {
  // The cap, enforced at the moment a mandate actually starts consuming
  // anything. createCommission's check is upstream of the act; this one is the
  // act, and it is the one that was missing. The same exceptions it makes: a
  // day that has passed holds no slot, and the running bet keeps one.
  const all = await loadCommissions(profileId);
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  if (!roomToStart(all, id, today, opts.forBet)) {
    const running = all.filter((c) => c.id !== id && (c.status === 'active' || c.status === 'blocked') && !lapsedOn(c, today)).length;
    throw new Error(`${running} are already running. Finish or stop one before starting this.`);
  }
  const now = new Date().toISOString();
  const { data, error } = await copilotDb().from('copilot_commissions')
    .update({ status: 'active', approved_at: now })
    .eq('profile_id', profileId).eq('id', id).eq('status', 'draft')
    .select(COMMISSION_COLS).maybeSingle();
  if (error) throw error;
  if (data) await logEvent(profileId, 'commission_approved', { commission_id: id });
  return (data as unknown as Commission) ?? null;
}

/**
 * Carry on after a question was answered. The only thing that clears 'blocked'.
 *
 * There was no such thing. A worker raised a needs_you, the commission blocked,
 * dueCommissions stopped dispatching it, and the sheet offered "It is finished"
 * or "Call it off" — so a mandate that asked a question was a dead end, and the
 * only path that actually resumed one was the worker clearing its own gate,
 * which is exactly the path nextStatus now refuses.
 */
export async function unblockCommission(profileId: string, id: string, answer?: string | null): Promise<Commission | null> {
  const said = answer?.trim().slice(0, SUMMARY_MAX);

  // The answer is written BEFORE the status moves, and the order is the point.
  // Flipping first and failing to record would clear the gate and lose the one
  // thing the worker is waiting for — a mandate that carries on knowing nothing
  // more than it did, which is the exact state this whole change exists to end.
  // Written as an event rather than a column because an answer is a line in the
  // thread: the user reads it under the question, and briefLog carries it out.
  if (said) {
    const { error } = await copilotDb().from('copilot_commission_events').insert({
      commission_id: id, profile_id: profileId, kind: 'answered', step: null, summary: said, artifact: null,
    });
    // A database that has not had 20260919 rejects 'answered' on the check
    // constraint. Carrying on would unblock the mandate and silently drop the
    // answer, so it stops here and says why — the user can answer again once
    // the migration is applied, and nothing has been lost in the meantime.
    if (error) throw new Error('Could not record your answer, so nothing has been changed. The 20260919 migration may not be applied yet.');
  }

  const { data, error } = await copilotDb().from('copilot_commissions')
    .update({ status: 'active' })
    .eq('profile_id', profileId).eq('id', id).eq('status', 'blocked')
    .select(COMMISSION_COLS).maybeSingle();
  if (error) throw error;
  if (data) await logEvent(profileId, 'commission_unblocked', { commission_id: id, answered: !!said });
  return (data as unknown as Commission) ?? null;
}

/**
 * The person's reply on a job, written without clearing the job: for a job that
 * has asked more than one thing at once (two messages waiting for an OK), where
 * answering one must not start it again while the other still waits. Throws,
 * for the same reason unblockCommission refuses to move without it.
 */
export async function insertAnswered(profileId: string, id: string, answer: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_commission_events').insert({
    commission_id: id, profile_id: profileId, kind: 'answered', step: null, summary: answer.trim().slice(0, SUMMARY_MAX), artifact: null,
  });
  if (error) throw new Error('Could not record your answer. The 20260919 migration may not be applied yet.');
}

/**
 * Close a mandate, and record what it turned out to be worth.
 *
 * Two writes, in this order, and the order is the whole design.
 *
 * The close goes first. If the ledger insert fails — an unapplied 20260921
 * rejects `delivered` on the kind check and move_id with PGRST204 — the mandate
 * is already closed and the user's own sentence is already in
 * copilot_commissions.outcome, where the sheet renders it. The caller is told the
 * verdict did not reach the ledger and can say so. The other order loses either
 * the close or the answer, and a worth answer typed into a mandate that stayed
 * open is the worst of the three outcomes.
 *
 * Recording is what makes closing informative rather than tidy. Before this, a
 * commission could run for a week, spend worker minutes and be closed, and the
 * only trace was free text in a column nothing read — so scoreMove weighted
 * commission work by kindPrior forever, and "was any of this worth it" had no row
 * to read. `nothing` is a real answer here and the one the ranker most needs.
 */
export async function closeCommission(
  profileId: string,
  id: string,
  status: 'done' | 'stopped',
  worth?: { kind: WorthKind; amount?: number | null; note?: string | null },
): Promise<{ recorded: boolean; reason?: string }> {
  // Non-fatal, and deliberately so. The currency only formats a sentence, and a
  // transient profile read must never be the reason a mandate cannot be closed —
  // that would put the close behind the cosmetic half of this function, which is
  // the inversion the write order below exists to prevent.
  // A worker's worth is sales money, so the goal's currency first (metrics.ts salesCurrency).
  const currency = worth
    ? await Promise.all([getProfile(profileId), copilotDb().from('copilot_goals').select('metric, unit, priority').eq('profile_id', profileId).eq('status', 'active')])
      .then(([p, g]) => (p?.finance?.currency || (g.data ?? []).length ? salesCurrency(p?.finance, (g.data ?? []) as Array<{ metric: string; unit: string | null; priority: number }>) : ''))
      .catch(() => '')
    : '';
  // Written whether or not the ledger accepts the row, so the sentence survives
  // an unapplied migration. See worthSentence.
  const sentence = worth ? worthSentence(worth.kind, worth.amount, worth.note, currency) : null;

  await copilotDb().from('copilot_commissions')
    .update({ status, closed_at: new Date().toISOString(), outcome: sentence?.slice(0, 300) ?? null })
    .eq('profile_id', profileId).eq('id', id);
  await logEvent(profileId, 'commission_closed', { commission_id: id, status, worth: worth?.kind ?? null });

  if (!worth) return { recorded: false };
  try {
    await recordOutcome(profileId, {
      kind: worth.kind,
      commission_id: id,
      // Always the user's. A worker that could file its own work as valuable
      // would be grading the one number that decides whether it keeps getting
      // work — invariant 10, where it matters most.
      source: 'manual',
      amount: worth.amount ?? null,
      currency: currency || null,
      note: worth.note?.slice(0, WORTH_NOTE_MAX) ?? null,
    });
    return { recorded: true };
  } catch (e) {
    // Surfaced, never swallowed. The mandate IS closed and the sentence IS saved;
    // what did not happen is the part that changes future ranking, and a screen
    // that reported a clean close would be claiming the app had learned something
    // it has not.
    console.error('[copilot] worth not recorded', e);
    return {
      recorded: false,
      reason: 'Closed, and your answer is saved on the mandate — but it did not reach the ledger, so it will not change what gets suggested. The 20260921 migration may not be applied yet.',
    };
  }
}

/**
 * A job handed over with nothing back yet — to the Claude agent, whose results
 * arrive later through its session. Moving last_run_at keeps dueCommissions
 * handing the night's jobs out oldest-first rather than the same one first.
 */
export async function touchCommissionRun(profileId: string, id: string): Promise<void> {
  await copilotDb().from('copilot_commissions').update({ last_run_at: new Date().toISOString() }).eq('profile_id', profileId).eq('id', id);
}

/** Mark the thread read, so "since you last looked" means something. */
export async function markCommissionSeen(profileId: string, id: string): Promise<void> {
  await copilotDb().from('copilot_commissions').update({ seen_at: new Date().toISOString() })
    .eq('profile_id', profileId).eq('id', id);
}

/**
 * Record what a worker did, and move the commission to whatever that makes it.
 *
 * The status is computed by nextStatus from the events themselves, never taken
 * from what the worker claimed — see the comment there. A worker cannot mark
 * its own homework, and the cheapest way to look successful would otherwise be
 * to report success.
 */
export async function recordCommissionWork(
  profileId: string,
  commission: Commission,
  result: CommissionResult,
  /** The app's check of a done in this result (deliver.ts acceptWork). A done that failed it does not close the job. */
  verdict: { passed: boolean; final: boolean } | null = null,
): Promise<{ status: CommissionStatus; events: CommissionEvent[] }> {
  const db = copilotDb();
  // Insert and select back, so the caller gets the rows WITH their real ids.
  // The dispatcher used to synthesise `pending:${id}:${summary}` keys for the
  // events it had just written, which would have produced one Move tonight and
  // a second for the same question tomorrow under the real uuid.
  let written: CommissionEvent[] = [];
  if (result.events.length) {
    const { data, error } = await db.from('copilot_commission_events').insert(result.events.map((e) => ({
      commission_id: commission.id,
      profile_id: profileId,
      kind: e.kind,
      step: e.step,
      summary: e.summary,
      artifact: e.artifact,
    }))).select(COMMISSION_EVENT_COLS);
    // A log that will not write is worth knowing about, but not worth losing the
    // status update over — the commission still moved.
    if (error) console.error('[copilot/commission] log write failed:', error.message);
    else written = (data ?? []) as unknown as CommissionEvent[];
  }

  const status = nextStatus(commission.status, result.events, verdict);
  const patch: Record<string, unknown> = { last_run_at: new Date().toISOString(), status };
  if (result.plan) patch.plan = result.plan;
  if (status === 'done') {
    patch.closed_at = new Date().toISOString();
    patch.outcome = result.events.find((e) => e.kind === 'done')?.summary?.slice(0, 300) ?? null;
  }
  await db.from('copilot_commissions').update(patch).eq('profile_id', profileId).eq('id', commission.id);
  // What it IS now, not what it was when the caller loaded it. The dispatcher
  // reads this to decide whether to raise the ask in the same pass.
  return { status, events: written };
}

// — the recent record: what the You tab's review is counted from —

const RECENT_OUTCOME_COLS = 'id, kind, amount, currency, note, source, occurred_at, opportunity_id';

/**
 * The last RECENT_DAYS of outcomes, answered Moves, logged deep work and sends.
 *
 * Each of the four degrades on its own and says so in `unreadable`. The
 * degrading is required — code and schema deploy separately here, and a You tab
 * that went blank over a missing column would be worse than one missing a line.
 * The saying so is invariant 13: an empty list is also exactly what a quiet week
 * looks like, so a read that failed and a week where nothing happened would
 * otherwise render the same calm screen.
 *
 * `who` is filled in by loadHome, which already holds the titles.
 */
export async function loadRecentRows(profileId: string, now = new Date()): Promise<Omit<RecentLedger, 'today'>> {
  const db = copilotDb();
  const since = new Date(now.getTime() - RECENT_DAYS * 86_400_000).toISOString();
  const unreadable: string[] = [];

  const outcomes = (async (): Promise<RecentOutcome[]> => {
    const read = (cols: string) => db.from('copilot_outcomes').select(cols)
      .eq('profile_id', profileId).gte('occurred_at', since)
      .order('occurred_at', { ascending: false }).limit(80);
    // commission_id ships in 20260921, which this code does not wait for.
    let r = await read(`${RECENT_OUTCOME_COLS}, commission_id`);
    if (r.error) r = await read(RECENT_OUTCOME_COLS);
    if (r.error) { unreadable.push('logged outcomes'); return []; }
    return ((r.data ?? []) as unknown as Array<Omit<RecentOutcome, 'who' | 'commission_id'> & { commission_id?: string | null }>)
      .map((o) => ({ ...o, commission_id: o.commission_id ?? null, who: null }));
  })();

  const answered = (async (): Promise<AnsweredMove[]> => {
    const r = await db.from('copilot_moves').select('id, job, kind, headline, status, acted_at')
      .eq('profile_id', profileId).in('status', ['done', 'dismissed']).gte('acted_at', since)
      .order('acted_at', { ascending: false }).limit(60);
    if (r.error) { unreadable.push('answered suggestions'); return []; }
    return (r.data ?? []) as AnsweredMove[];
  })();

  const focus = (async () => {
    const r = await db.from('copilot_events').select('id, payload, created_at')
      .eq('profile_id', profileId).eq('event_type', FOCUS_EVENT).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(200);
    if (r.error) { unreadable.push('deep-work log'); return []; }
    return focusFromEvents((r.data ?? []) as Array<{ id: number; payload: unknown; created_at: string }>);
  })();

  const sentAt = (async (): Promise<string[]> => {
    const r = await db.from('copilot_executions').select('sent_at')
      .eq('profile_id', profileId).eq('approval_state', 'sent').gte('sent_at', since)
      .order('sent_at', { ascending: false }).limit(500);
    if (r.error) { unreadable.push('sent messages'); return []; }
    return ((r.data ?? []) as Array<{ sent_at: string | null }>).map((x) => x.sent_at).filter((x): x is string => !!x);
  })();

  const [o, a, f, s] = await Promise.all([outcomes, answered, focus, sentAt]);
  return { outcomes: o, answered: a, focus: f, sentAt: s, unreadable };
}

/**
 * Log one block of deep work. Throws on failure, deliberately: logEvent swallows
 * its error, and a focus log that did not save while the tile said "Logged" is
 * the calm screen over a failure that invariant 13 is written against.
 */
export async function insertFocus(profileId: string, f: FocusInput): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').insert({
    profile_id: profileId,
    event_type: FOCUS_EVENT,
    payload: { minutes: f.minutes, on: f.on, note: f.note },
  });
  if (error) throw new Error(describeDbError(error, 'Could not log that.'));
}

/** Remove one block. Only a focus row, only this profile's — the events table holds everything else too. */
export async function deleteFocus(profileId: string, id: string): Promise<void> {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Not a logged block.');
  const { error } = await copilotDb().from('copilot_events').delete()
    .eq('profile_id', profileId).eq('event_type', FOCUS_EVENT).eq('id', n);
  if (error) throw new Error(describeDbError(error, 'Could not remove that.'));
}

// — hunts: the web searches the app plans for itself (hunts.ts, hunting.ts) —

const HUNT_COLS = 'id, kind, query, area, label, status, origin, commission_id, last_run_at, last_found, last_dropped, last_error, created_at';

/**
 * Every search this profile has, oldest first, retired ones included — the
 * planner reads those too, so it never plans the same words twice.
 *
 * Degrades on its own and says why. The table ships in 20260925, and without it
 * the planner cannot keep a search: the Scout on Work says so, rather than the
 * web quietly never being searched (invariant 13).
 */
export async function loadHunts(profileId: string): Promise<{ hunts: Hunt[]; unreadable: string | null }> {
  const { data, error } = await copilotDb().from('copilot_hunts').select(HUNT_COLS)
    .eq('profile_id', profileId).order('created_at', { ascending: true }).limit(40);
  if (error) {
    const missing = error.code === '42P01' || error.code === 'PGRST205';
    return { hunts: [], unreadable: missing ? 'Its web searches cannot be saved yet — apply 20260925_copilot_hunts.sql.' : describeDbError(error, 'Could not read its web searches.') };
  }
  return { hunts: (data ?? []) as unknown as Hunt[], unreadable: null };
}

/**
 * What the screen needs of the searches: whether they can run, and whether they
 * failed. A search that ran records its own failure on its row; a plan that
 * could not be made or saved throws into the supply run, which keeps it on the
 * run's web entry — and this is where the Scout reads it back, so it is not only
 * in a log (invariant 13). The latest run that reached the web: a run that
 * stopped before it says nothing about it either way.
 */
export async function loadHunting(profileId: string): Promise<HomeData['hunting']> {
  const [{ hunts, unreadable }, web] = await Promise.all([
    loadHunts(profileId),
    copilotDb().from('copilot_agent_runs').select('web:output->perAdapter->web')
      .eq('profile_id', profileId).eq('kind', 'supply').not('output->perAdapter->web', 'is', null)
      .order('started_at', { ascending: false }).limit(1).maybeSingle()
      .then((r) => ((r.data as { web?: { error?: string } | null } | null)?.web ?? null)),
  ]);
  return { hunts: hunts.filter((h) => h.status === 'active'), webReady: exaConfigured(), unreadable, lastError: web?.error ?? null };
}

/**
 * Counted from the rows each search put in the pool, never from the finder's
 * own report of what it found — a finder that says "ten" and a pool that holds
 * two are two different numbers, and only the second is real. A find judged
 * below the bar is never shown, so it is counted as unwanted, not waiting.
 */
export async function loadHuntYield(profileId: string, huntIds: string[]): Promise<Record<string, HuntYield>> {
  if (!huntIds.length) return {};
  const { data, error } = await copilotDb().from('copilot_opportunities')
    .select('id, status, fit_score, scored_at, hunt_id:data->>hunt_id')
    .eq('profile_id', profileId).in('data->>hunt_id', huntIds).limit(1000);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Array<{ id: string; status: string; fit_score: number; scored_at: string | null; hunt_id: string }>;
  const exec = await latestExecutionByOpportunity(profileId, rows.map((r) => r.id));
  return huntYield(rows.map((r) => ({
    hunt_id: r.hunt_id, status: r.status,
    drafted: !!exec[r.id] && exec[r.id].approval_state !== 'cancelled',
    below: belowBar(r),
  })));
}

/** Save what the planner decided. Throws on a write that failed: a plan that did not save must not look like one that ran. */
export async function insertPlannedHunts(profileId: string, items: HuntPlanItem[]): Promise<Hunt[]> {
  if (!items.length) return [];
  const { data, error } = await copilotDb().from('copilot_hunts').insert(items.map((i) => ({
    profile_id: profileId, kind: i.kind, query: i.query, area: i.area, label: i.label, origin: 'suggested', status: 'active',
  }))).select(HUNT_COLS);
  if (error) throw new Error(describeDbError(error, 'Could not save its web searches.'));
  return (data ?? []) as unknown as Hunt[];
}

/** What a run did, on the search itself: the next run clears an error, a failure never looks quiet. */
export async function recordHuntRun(profileId: string, id: string, run: { found: number; error: string | null }): Promise<void> {
  await copilotDb().from('copilot_hunts')
    .update({ last_run_at: new Date().toISOString(), last_found: run.found, last_error: run.error?.slice(0, 200) ?? null })
    .eq('profile_id', profileId).eq('id', id)
    .then(({ error }) => { if (error) console.error('[copilot/hunts] could not record a run:', error.message); });
}

/**
 * Retire searches that have said what they are worth. Paused, not deleted: the
 * row is how the planner knows not to plan the same words again, and what they
 * found stays in the pool, judged like anything else.
 */
export async function retireHunts(profileId: string, which: Array<{ id: string; why: string }>): Promise<void> {
  for (const w of which) {
    const { error } = await copilotDb().from('copilot_hunts')
      .update({ status: 'paused', last_error: w.why.slice(0, 200) })
      .eq('profile_id', profileId).eq('id', w.id);
    if (error) throw new Error(describeDbError(error, 'Could not retire a web search.'));
  }
  if (which.length) await logEvent(profileId, 'hunts_retired', { ids: which.map((w) => w.id), why: which.map((w) => w.why) });
}

/**
 * The offer changed, so every search planned from the old one is retired and
 * the next run plans from the new one. Only the app's own: a row the user wrote
 * when hunts had a sheet was never read off the offer, so a new offer does not
 * make it wrong — spentHunts judges it on what it brings in. Never throws: the
 * offer has already saved, and a search table that is not there yet must not
 * be the reason it looks like it did not; the planner will find the same
 * missing table and say so.
 */
export async function retireAutoHunts(profileId: string, why: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_hunts')
    .update({ status: 'paused', last_error: why.slice(0, 200) })
    .eq('profile_id', profileId).eq('origin', 'suggested').eq('status', 'active');
  if (error && error.code !== '42P01' && error.code !== 'PGRST205') console.error('[copilot/hunts] could not retire on offer change:', error.message);
}

/* ─── The count link (signal.ts) ──────────────────────────────────────────── */

/**
 * The count link's rows: the links made and the signals recorded, newest first.
 * Never throws: a failed read is `unreadable`, said where the link is rather
 * than shown as a link that recorded nothing (invariant 13).
 */
export async function loadSignals(profileId: string): Promise<{ rows: SignalEventRow[]; unreadable: string | null }> {
  try {
    const { data, error } = await copilotDb().from('copilot_events')
      .select('id, event_type, payload, created_at')
      .eq('profile_id', profileId).in('event_type', [...SIGNAL_EVENTS])
      .order('created_at', { ascending: false }).limit(SIGNALS_KEPT);
    if (error) return { rows: [], unreadable: error.message };
    return { rows: (data ?? []) as SignalEventRow[], unreadable: null };
  } catch (e) {
    return { rows: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** A new count link: a new generation, which ends every older link at once. Returns the generation. */
export async function makeSignalLink(profileId: string): Promise<string> {
  const gen = randomBytes(12).toString('base64url');
  const { error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: SIGNAL_LINK, payload: { gen } });
  if (error) throw new Error(describeDbError(error, 'Could not make a link.'));
  return gen;
}

/** The generation of the link in use, or null before one was made. Throws when it cannot be read: a link nobody can check is not one to count from. */
export async function signalGeneration(profileId: string): Promise<string | null> {
  const { data, error } = await copilotDb().from('copilot_events')
    .select('payload').eq('profile_id', profileId).eq('event_type', SIGNAL_LINK)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(describeDbError(error, 'Could not read the link.'));
  const gen = (data as { payload?: { gen?: unknown } } | null)?.payload?.gen;
  return typeof gen === 'string' ? gen : null;
}

/**
 * One signal, for the account a link names. A retry of the same event (`ref`)
 * is one signal. A sale that counts is an outcome won before it is a signal —
 * the pay part, the verdict, the goal and the history then see it as they see a
 * sale logged by hand — and a sale that could not be recorded is kept as a
 * failed signal and thrown, so the sender tries again and the sheet says why.
 */
export async function recordSignal(profileId: string, d: SignalDraft): Promise<{ status: 'counted' | 'kept' | 'duplicate'; why: string | null }> {
  const db = copilotDb();
  if (d.ref) {
    const { data, error } = await db.from('copilot_events').select('payload')
      .eq('profile_id', profileId).eq('event_type', SIGNAL_IN).eq('payload->>ref', d.ref).limit(5);
    if (error) throw new Error(describeDbError(error, 'Could not check for a repeat.'));
    if ((data ?? []).some((r: { payload?: { failed?: unknown } }) => r.payload?.failed !== true)) return { status: 'duplicate', why: null };
  }
  const [profile, goalsRead] = await Promise.all([
    getProfile(profileId),
    db.from('copilot_goals').select('metric, unit, priority').eq('profile_id', profileId).eq('status', 'active'),
  ]);
  if (!profile) throw new Error('There is no account here any more.');
  const sales = toCode(salesCurrency(profile.finance, (goalsRead.data ?? []) as Array<{ metric: string; unit: string | null; priority?: number }>));
  const c = signalCounts(d, sales);
  let outcome: string | null = null;
  if (d.kind === 'sale' && c.counted) {
    try {
      outcome = (await recordOutcome(profileId, {
        kind: 'won', amount: d.amount, currency: d.currency, source: 'webhook',
        note: d.from === 'stripe' ? 'Paid through Stripe' : 'From your count link',
      })).id;
    } catch (e) {
      const why = `The sale could not be recorded: ${describeDbError(e, 'it did not save')}`;
      // Kept so the sheet can say it, then thrown so the sender tries again. If
      // even this write fails the sender still gets the first reason.
      await db.from('copilot_events').insert({ profile_id: profileId, event_type: SIGNAL_IN, payload: { ...d, counted: false, failed: true, why } });
      throw new Error(why);
    }
  }
  const { error } = await db.from('copilot_events').insert({ profile_id: profileId, event_type: SIGNAL_IN, payload: { ...d, counted: c.counted, why: c.why, outcome } });
  // The sale itself is in: a signal row that did not save loses only its line on
  // the sheet, and failing here would make the sender send the sale again.
  if (error && !outcome) throw new Error(describeDbError(error, 'Could not count that.'));
  return { status: c.counted ? 'counted' : 'kept', why: c.why ?? (error ? `Counted, but its line on your sheet did not save: ${error.message}` : null) };
}

/* ─── What Claude proposed (proposals.ts) ─────────────────────────────────── */

/** The proposals and their ends, newest first. Never throws: a failed read is `unreadable`, said where they are listed (invariant 13). */
export async function loadProposals(profileId: string): Promise<{ rows: ProposalEventRow[]; unreadable: string | null }> {
  try {
    const { data, error } = await copilotDb().from('copilot_events')
      .select('id, event_type, payload, created_at')
      .eq('profile_id', profileId).in('event_type', [...PROPOSAL_EVENTS])
      .order('created_at', { ascending: false }).limit(300);
    if (error) return { rows: [], unreadable: error.message };
    return { rows: (data ?? []) as ProposalEventRow[], unreadable: null };
  } catch (e) {
    return { rows: [], unreadable: e instanceof Error ? e.message : String(e) };
  }
}

/** One proposal, as validated. Returns its id. */
export async function insertProposal(profileId: string, payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type: MCP_PROPOSAL, payload }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not keep that proposal.'));
  return String((data as { id: number | string }).id);
}

/**
 * Ends a proposal — kept or dropped — once. The end is written and read back:
 * of two taps that raced, the first end written stands and the second takes its
 * own back, so a conversation kept twice is logged once. True when this end is
 * the one that stands.
 */
export async function claimProposal(profileId: string, proposal: string, outcome: ProposalOutcome): Promise<boolean> {
  const db = copilotDb();
  const { data, error } = await db.from('copilot_events').insert({ profile_id: profileId, event_type: MCP_PROPOSAL_END, payload: { proposal, outcome } }).select('id').single();
  if (error) throw new Error(describeDbError(error, 'Could not answer that proposal.'));
  const mine = Number((data as { id: number }).id);
  const ends = await db.from('copilot_events').select('id').eq('profile_id', profileId).eq('event_type', MCP_PROPOSAL_END).eq('payload->>proposal', proposal).order('id', { ascending: true }).limit(5);
  if (ends.error) throw new Error(describeDbError(ends.error, 'Could not check that proposal.'));
  const first = Number((ends.data ?? [])[0]?.id ?? mine);
  if (first === mine) return true;
  const undo = await db.from('copilot_events').delete().eq('profile_id', profileId).eq('id', mine);
  if (undo.error) throw new Error(describeDbError(undo.error, 'That proposal was answered twice and the second could not be taken back.'));
  return false;
}

/** Takes back an end whose write it was answering did not save, so the proposal waits again rather than vanishing unkept. */
export async function unclaimProposal(profileId: string, proposal: string): Promise<void> {
  const { error } = await copilotDb().from('copilot_events').delete().eq('profile_id', profileId).eq('event_type', MCP_PROPOSAL_END).eq('payload->>proposal', proposal);
  if (error) throw new Error(describeDbError(error, 'The proposal could not be put back.'));
}
