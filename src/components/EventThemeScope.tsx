import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { deriveTheme, onSet, onStage } from '../lib/theme/deriveTheme';
import type { EventTheme } from '../lib/theme/eventTheme';
import { googleFontUrl } from '../lib/theme/fonts';

/** Load a Google Font once per page. */
export function useEventFont(family: string) {
  useEffect(() => {
    const href = googleFontUrl(family);
    if (document.querySelector(`link[href="${CSS.escape(href)}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }, [family]);
}

interface Props {
  theme: EventTheme;
  /** `set` is the main screen's sunburst set; everything else is the plain black stage. */
  room?: 'stage' | 'set';
  className?: string;
  children: ReactNode;
}

/** Applies an event's derived colour and font tokens (`--ev-*`) to everything inside. */
export function EventThemeScope({ theme, room = 'stage', className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const vars = useMemo(() => deriveTheme(room === 'set' ? onSet(theme) : onStage(theme)).vars, [theme, room]);
  useEventFont(theme.font);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  }, [vars]);

  return (
    <div ref={ref} className={['event-scope', className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
