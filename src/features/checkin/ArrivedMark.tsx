import { useEffect } from 'react';

/**
 * The tick that draws itself when a check-in goes through. On phones that support it, a short
 * buzz confirms it too, so a guest looking up from the screen still knows it worked.
 */
export function ArrivedMark() {
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm && 'vibrate' in navigator) navigator.vibrate(40);
  }, []);

  return (
    <svg className="arrived-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle className="arrived-mark__ring" cx="24" cy="24" r="22" />
      <path className="arrived-mark__tick" d="M14 24.5l7 7 13-14" pathLength={1} />
    </svg>
  );
}
