import { isMissingSchema } from './errors';
import { arr, bool, embeddedOne, num, obj, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';

export interface TeamSplitRow {
  id: string;
  name: string;
  teamCount: number;
  createdAt: string;
  members: { guestId: string; teamIndex: number }[];
}

export interface PickRow {
  id: string;
  label: string | null;
  fullName: string;
  pickedAt: string;
}

export interface TimerState {
  label: string | null;
  seconds: number;
  running: boolean;
  secondsLeft: number;
}

export interface ToolsData {
  splits: TeamSplitRow[];
  picks: PickRow[];
  timer: TimerState | null;
  wallMode: string;
  wallSplitId: string | null;
}

export type ToolsResult = { kind: 'ok'; data: ToolsData } | { kind: 'unavailable' };

export async function loadTools(eventId: string): Promise<ToolsResult> {
  const [splits, picks, timer, event] = await Promise.all([
    supabase
      .from('team_splits')
      .select('id, name, team_count, created_at, team_members(guest_id, team_index)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false }),
    supabase
      .from('picks')
      .select('id, label, picked_at, guests(full_name)')
      .eq('event_id', eventId)
      .order('picked_at', { ascending: false })
      .limit(20),
    supabase.rpc('wall_timer', { p_event_id: eventId }),
    supabase.from('events').select('wall_mode, wall_split_id').eq('id', eventId).single(),
  ]);
  if ([splits.error, picks.error, timer.error, event.error].some((error) => error && isMissingSchema(error))) {
    return { kind: 'unavailable' };
  }
  const eventRow = obj(unwrap(event), 'wall setting');
  const timerValue: unknown = unwrap(timer);
  const timerRow = timerValue === null ? null : obj(timerValue, 'timer');
  return {
    kind: 'ok',
    data: {
      splits: (unwrap(splits) ?? []).map((row) => {
        const o = obj(row, 'team split');
        return {
          id: str(o, 'id'),
          name: str(o, 'name'),
          teamCount: num(o, 'team_count'),
          createdAt: str(o, 'created_at'),
          members: arr(o.team_members, 'team members').map((member) => {
            const m = obj(member, 'team member');
            return { guestId: str(m, 'guest_id'), teamIndex: num(m, 'team_index') };
          }),
        };
      }),
      picks: (unwrap(picks) ?? []).map((row) => {
        const o = obj(row, 'pick');
        const guest = embeddedOne(o.guests, 'picked guest');
        return {
          id: str(o, 'id'),
          label: strOrNull(o, 'label'),
          fullName: guest ? str(guest, 'full_name') : 'Removed guest',
          pickedAt: str(o, 'picked_at'),
        };
      }),
      timer: timerRow
        ? {
            label: strOrNull(timerRow, 'label'),
            seconds: num(timerRow, 'seconds'),
            running: bool(timerRow, 'running'),
            secondsLeft: num(timerRow, 'seconds_left'),
          }
        : null,
      wallMode: str(eventRow, 'wall_mode'),
      wallSplitId: strOrNull(eventRow, 'wall_split_id'),
    },
  };
}

/** Saves the split and puts it on the wall. */
export async function saveTeamSplit(eventId: string, name: string, teams: readonly (readonly string[])[]): Promise<string> {
  const id: unknown = unwrap(await supabase.rpc('save_team_split', { p_event_id: eventId, p_name: name, p_teams: teams }));
  if (typeof id !== 'string') throw new Error('The teams were not saved. Try again.');
  await showTeamsOnWall(eventId, id);
  return id;
}

export async function deleteTeamSplit(splitId: string): Promise<void> {
  unwrap(await supabase.from('team_splits').delete().eq('id', splitId));
}

export async function showTeamsOnWall(eventId: string, splitId: string): Promise<void> {
  unwrap(await supabase.from('events').update({ wall_mode: 'teams', wall_split_id: splitId }).eq('id', eventId));
}

/** Picks someone and puts the reveal on the wall. */
export async function pickGuest(eventId: string, label: string, excludePicked: boolean): Promise<string> {
  const o = obj(
    unwrap(await supabase.rpc('pick_guest', { p_event_id: eventId, p_label: label, p_exclude_picked: excludePicked })),
    'pick',
  );
  unwrap(await supabase.from('events').update({ wall_mode: 'pick' }).eq('id', eventId));
  return str(o, 'full_name');
}

export type TimerAction = 'start' | 'pause' | 'resume' | 'reset';

export async function timerControl(eventId: string, action: TimerAction, seconds?: number, label?: string): Promise<void> {
  unwrap(
    await supabase.rpc('timer_control', {
      p_event_id: eventId,
      p_action: action,
      p_seconds: seconds ?? null,
      p_label: label ?? null,
    }),
  );
}
