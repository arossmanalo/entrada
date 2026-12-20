import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 4;
const EDGE = 8;
/** Opens upwards only when below has less than this and above has more. */
const MIN_BELOW = 240;

/**
 * A panel tied to the control that opens it, shown with the Popover API so it sits in the top
 * layer: dialogs and scrolling tables can't clip it, and Escape or a click elsewhere closes it
 * without also closing a dialog behind it.
 */
export function useAnchoredPopover<Anchor extends HTMLElement, Panel extends HTMLElement>() {
  const anchorRef = useRef<Anchor>(null);
  const panelRef = useRef<Panel>(null);
  const [open, setOpen] = useState(false);
  /** A press on the anchor while open closes the panel; the click after it must not reopen it. */
  const openAtPress = useRef(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onToggle = (event: Event) => {
      if (event instanceof ToggleEvent) setOpen(event.newState === 'open');
    };
    panel.addEventListener('toggle', onToggle);
    return () => panel.removeEventListener('toggle', onToggle);
  }, []);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const rect = anchor.getBoundingClientRect();
    panel.style.minWidth = `${rect.width}px`;
    panel.style.maxHeight = '';
    const natural = panel.scrollHeight;
    const below = window.innerHeight - rect.bottom - GAP - EDGE;
    const above = rect.top - GAP - EDGE;
    const upwards = below < Math.min(natural, MIN_BELOW) && above > below;
    const room = upwards ? above : below;
    const height = Math.min(natural, room);
    panel.style.maxHeight = `${room}px`;
    panel.style.top = `${upwards ? rect.top - GAP - height : rect.bottom + GAP}px`;
    const width = panel.offsetWidth;
    panel.style.left = `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE))}px`;
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    // Scrolling anything (the page, a dialog, a table) moves the anchor.
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  const show = useCallback(() => {
    const panel = panelRef.current;
    if (panel && !panel.matches(':popover-open')) panel.showPopover();
  }, []);

  const hide = useCallback(() => {
    const panel = panelRef.current;
    if (panel?.matches(':popover-open')) panel.hidePopover();
  }, []);

  /** Pointer handlers for the anchor: a press toggles the panel open and shut. */
  const anchorPointer = {
    onPointerDown: () => {
      openAtPress.current = open;
    },
    onClick: () => {
      if (openAtPress.current) {
        openAtPress.current = false;
        hide();
      } else {
        show();
      }
    },
  };

  return { anchorRef, panelRef, open, show, hide, place, anchorPointer };
}
