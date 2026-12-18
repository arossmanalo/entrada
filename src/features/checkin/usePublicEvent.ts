import { useCallback } from 'react';
import { getPublicEvent } from '../../api/public';
import { useResource } from '../../hooks/useResource';

export function usePublicEvent(slug: string) {
  const load = useCallback(() => getPublicEvent(slug), [slug]);
  return useResource(load);
}
