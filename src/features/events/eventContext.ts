import { useOutletContext } from 'react-router';
import type { EventRow } from '../../api/types';

export interface EventContext {
  event: EventRow;
  replaceEvent: (event: EventRow) => void;
}

export function useEventContext(): EventContext {
  return useOutletContext<EventContext>();
}
