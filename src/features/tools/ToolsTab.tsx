import { useCallback } from 'react';
import { Skeleton } from '../../components/Skeleton';
import { listGuests } from '../../api/guests';
import { loadTools } from '../../api/tools';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { useEventContext } from '../events/eventContext';
import { PickerPanel } from './PickerPanel';
import { TeamMaker } from './TeamMaker';
import { TimerPanel } from './TimerPanel';
import './ToolsTab.css';

const PINGS = ['teams', 'pick', 'timer', 'wall_mode', 'check_in'];

/** Host tools for the floor: team maker, random picker and countdown timer. */
export function ToolsTab() {
  const { event } = useEventContext();
  const load = useCallback(async () => {
    const [tools, guests] = await Promise.all([loadTools(event.id), listGuests(event.id)]);
    return { tools, checkedIn: guests.filter((guest) => guest.checkedInAt !== null) };
  }, [event.id]);
  const data = useResource(load);
  const { reload } = data;
  useWallPing(event.slug, PINGS, () => void reload());

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading host tools…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load the host tools. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  const { tools, checkedIn } = data.data;
  if (tools.kind === 'unavailable') {
    return (
      <div className="notice notice--warn">
        <p>
          These tools need a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0008_teams_picker_timer.sql</code> (and the other new scripts), then reload this page.
        </p>
      </div>
    );
  }
  const refresh = async () => {
    await reload();
  };
  return (
    <div className="tools">
      <TimerPanel eventId={event.id} timer={tools.data.timer} onWall={tools.data.wallMode === 'timer'} onChanged={refresh} />
      <PickerPanel eventId={event.id} timezone={event.timezone} picks={tools.data.picks} onChanged={refresh} />
      <TeamMaker
        eventId={event.id}
        timezone={event.timezone}
        checkedIn={checkedIn}
        splits={tools.data.splits}
        wallSplitId={tools.data.wallMode === 'teams' ? tools.data.wallSplitId : null}
        onChanged={refresh}
      />
    </div>
  );
}
