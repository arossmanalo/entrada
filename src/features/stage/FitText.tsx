import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { linesForBox } from '../../lib/fitLines';

/** The size everything is measured at before it is scaled to the box. */
const TRIAL_PX = 100;

function fit(box: HTMLElement, inner: HTMLElement) {
  inner.style.fontSize = `${TRIAL_PX}px`;
  const scale = Math.min(box.clientWidth / inner.offsetWidth, box.clientHeight / inner.offsetHeight);
  if (Number.isFinite(scale) && scale > 0) inner.style.fontSize = `${Math.floor(TRIAL_PX * scale * 10) / 10}px`;
}

/**
 * Sets what's inside as large as its box allows, whatever the words or the event's font. The
 * box takes its size from the layout; everything inside must be sized in ems.
 */
export function FitBox({ className, children }: { className: string; children: ReactNode }) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);

  // Every render may bring new words, so measure each time; the observers cover the rest.
  useLayoutEffect(() => {
    if (boxRef.current && innerRef.current) fit(boxRef.current, innerRef.current);
  });

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const refit = () => fit(box, inner);
    const observer = new ResizeObserver(refit);
    observer.observe(box);
    document.fonts.addEventListener('loadingdone', refit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', refit);
    };
  }, []);

  return (
    <span ref={boxRef} className={className}>
      <span ref={innerRef} className="fit__inner">
        {children}
      </span>
    </span>
  );
}

/** Words set as large as their box allows, broken where that makes them largest. */
export function FitText({
  text,
  aspect,
  maxLines = 3,
  align = 'centre',
  className,
}: {
  text: string;
  /** About how many times wider than tall the box is; picks the line breaks. */
  aspect: number;
  maxLines?: number;
  align?: 'centre' | 'start';
  className?: string;
}) {
  return (
    <FitBox className={['fit', align === 'start' ? 'fit--start' : null, className].filter(Boolean).join(' ')}>
      {linesForBox(text, aspect, maxLines).map((line, index, lines) => (
        <span key={index} className="fit__line">
          {line}
          {/* The space the line break stands for, for screen readers and copied text. */}
          {index < lines.length - 1 ? ' ' : null}
        </span>
      ))}
    </FitBox>
  );
}
