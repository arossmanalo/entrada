import { useEffect, useRef } from 'react';

/** Keeps the latest value at hand for something long-running, without restarting it. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
