import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/errors';

export interface Resource<T> {
  status: 'loading' | 'ready' | 'error';
  /** Last good data; kept while reloading or after a failed reload. */
  data: T | null;
  error: string | null;
}

/**
 * Load data for a screen. `load` must be stable (wrap it in useCallback with its inputs).
 * A response that arrives after a newer request was started is ignored.
 */
export function useResource<T>(load: () => Promise<T>) {
  const [state, setState] = useState<Resource<T>>({ status: 'loading', data: null, error: null });
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setState((previous) => ({ status: 'loading', data: previous.data, error: null }));
    try {
      const data = await load();
      if (id === requestId.current) setState({ status: 'ready', data, error: null });
    } catch (error: unknown) {
      if (id === requestId.current) {
        setState((previous) => ({ status: 'error', data: previous.data, error: errorMessage(error) }));
      }
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Apply a local change (after a successful write) without refetching. */
  const setData = useCallback((update: (current: T) => T) => {
    setState((previous) => (previous.data === null ? previous : { ...previous, data: update(previous.data) }));
  }, []);

  return { ...state, reload, setData };
}
