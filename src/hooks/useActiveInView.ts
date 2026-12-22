import { useLayoutEffect, type RefObject } from 'react';

/**
 * Keeps the chosen option in sight in a row that scrolls sideways on a phone. `activeKey`
 * changes when the choice does; `selector` finds the chosen option within the row, which must
 * be positioned.
 */
export function useActiveInView(rowRef: RefObject<HTMLElement | null>, selector: string, activeKey: string): void {
  useLayoutEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector(selector);
    if (!row || !(active instanceof HTMLElement)) return;
    row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [rowRef, selector, activeKey]);
}
