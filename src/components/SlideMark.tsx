import { useLayoutEffect, useRef } from 'react';
import './SlideMark.css';

/**
 * The highlight behind the chosen option of a button group, which slides to the newly chosen
 * option instead of jumping. Put it first inside the group; the group must be positioned and
 * the options must leave their own "on" background to it. `activeKey` changes when the
 * choice does; `selector` finds the chosen option within the group.
 */
export function SlideMark({ selector, activeKey, className }: { selector: string; activeKey: string; className?: string }) {
  const markRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const mark = markRef.current;
    const group = mark?.parentElement;
    if (!mark || !group) return;

    const place = () => {
      const active = group.querySelector(selector);
      if (!(active instanceof HTMLElement)) {
        mark.hidden = true;
        return;
      }
      mark.hidden = false;
      mark.style.width = `${active.offsetWidth}px`;
      mark.style.height = `${active.offsetHeight}px`;
      mark.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    };

    place();
    // The first placement doesn't slide in from the corner; later ones do.
    const frame = requestAnimationFrame(() => mark.setAttribute('data-ready', ''));
    // Options can reflow (a wrapping row, a narrower window) or change size (the font arriving,
    // a badge appearing) without the choice changing.
    const observer = new ResizeObserver(place);
    observer.observe(group);
    for (const option of group.children) {
      if (option !== mark) observer.observe(option);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [selector, activeKey]);

  return <span ref={markRef} className={`slide-mark${className ? ` ${className}` : ''}`} aria-hidden="true" />;
}
