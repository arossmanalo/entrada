import { isMissingSchema } from './errors';
import { arr, bool, num, obj, oneOf, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';
import { EVENT_STATUSES, type EventStatus } from './types';

export interface HubPollOption {
  id: string;
  label: string;
}

export interface HubPoll {
  id: string;
  question: string;
  myOptionId: string | null;
  options: HubPollOption[];
}

export interface HubState {
  firstName: string;
  eventStatus: EventStatus;
  checkedIn: boolean;
  polls: HubPoll[];
}

export type HubResult = { kind: 'ok'; state: HubState } | { kind: 'unknown-ticket' } | { kind: 'unavailable' };

function parseHubPoll(value: unknown): HubPoll {
  const o = obj(value, 'poll');
  return {
    id: str(o, 'id'),
    question: str(o, 'question'),
    myOptionId: strOrNull(o, 'my_option_id'),
    options: arr(o.options, 'poll options').map((option) => {
      const p = obj(option, 'poll option');
      return { id: str(p, 'id'), label: str(p, 'label') };
    }),
  };
}

/** What this guest can take part in right now. */
export async function getHubState(slug: string, token: string): Promise<HubResult> {
  const result = await supabase.rpc('hub_state', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return { kind: 'unavailable' };
  const data: unknown = unwrap(result);
  if (data === null) return { kind: 'unknown-ticket' };
  const o = obj(data, 'hub');
  return {
    kind: 'ok',
    state: {
      firstName: str(o, 'first_name'),
      eventStatus: oneOf(o, 'event_status', EVENT_STATUSES),
      checkedIn: bool(o, 'checked_in'),
      polls: arr(o.polls, 'polls').map(parseHubPoll),
    },
  };
}

export async function castVote(slug: string, token: string, optionId: string): Promise<void> {
  unwrap(await supabase.rpc('cast_vote', { p_slug: slug, p_token: token, p_option_id: optionId }));
}

export interface WallPollOption {
  label: string;
  votes: number;
}

export interface WallPoll {
  question: string;
  status: 'open' | 'closed';
  total: number;
  options: WallPollOption[];
}

export type WallState = { mode: 'welcome' } | { mode: 'poll'; poll: WallPoll };

/** What the projector shows. A database without the polls migration always shows arrivals. */
export async function getWallState(slug: string): Promise<WallState> {
  const result = await supabase.rpc('public_wall', { p_slug: slug });
  if (result.error && isMissingSchema(result.error)) return { mode: 'welcome' };
  const data: unknown = unwrap(result);
  if (data === null) return { mode: 'welcome' };
  const o = obj(data, 'wall');
  if (oneOf(o, 'mode', ['welcome', 'poll'] as const) === 'welcome') return { mode: 'welcome' };
  const poll = obj(o.poll, 'wall poll');
  return {
    mode: 'poll',
    poll: {
      question: str(poll, 'question'),
      status: oneOf(poll, 'status', ['open', 'closed'] as const),
      total: num(poll, 'total'),
      options: arr(poll.options, 'wall poll options').map((option) => {
        const p = obj(option, 'wall poll option');
        return { label: str(p, 'label'), votes: num(p, 'votes') };
      }),
    },
  };
}
