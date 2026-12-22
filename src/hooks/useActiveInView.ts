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
    const centre = () => {
      row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    };
    centre();
    // The option grows when the font arrives, which can push it back over the edge.
    const observer = new ResizeObserver(centre);
    observer.observe(active);
    return () => observer.disconnect();
  }, [rowRef, selector, activeKey]);
}
