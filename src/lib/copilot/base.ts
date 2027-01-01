// src/lib/copilot/base.ts
// Lowest-level helpers shared by every copilot module. Nothing here imports
// another copilot module except db and types, so it can never form a cycle.

import { copilotDb, describeDbError } from './db';
import type { Action, Profile } from './types';

/**
 * Null means there is no such account, and only that. A read that failed throws:
 * it used to come back null as well, so an app opened while the database was
 * down greeted its owner as somebody new, one button from a second account over
 * the first, and a save that starts from "what was there" started from nothing.
 */
export async function getProfile(profileId: string): Promise<Profile | null> {
  const { data, error } = await copilotDb().from('copilot_profiles').select('*').eq('id', profileId).maybeSingle();
  if (error) throw new Error(describeDbError(error, 'Could not read your account just now.'));
  return (data as Profile | null) ?? null;
}

export async function touchProfile(profileId: string) {
  await copilotDb().from('copilot_profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', profileId);
}

export async function logEvent(profileId: string, event_type: string, payload: Record<string, unknown> = {}) {
  await copilotDb().from('copilot_events').insert({ profile_id: profileId, event_type, payload });
}

const ACTION_EVENT: Record<Action['status'], string> = {
  done: 'action_done',
  dismissed: 'action_dismissed',
  open: 'action_reopened',
};

export async function setActionStatus(profileId: string, id: string, status: Action['status']) {
  const db = copilotDb();
  const { data } = await db.from('copilot_actions').update({ status }).eq('id', id).eq('profile_id', profileId).select('id, kind, owner, title').maybeSingle();
  if (!data) return null;
  await logEvent(profileId, ACTION_EVENT[status], { action_id: id, kind: data.kind, owner: data.owner, title: data.title });
  return data;
}
