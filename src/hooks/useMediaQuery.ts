import { useEffect, useState } from 'react';

/** Whether a CSS media query holds, following it as the screen or its settings change. */
export function useMediaQuery(text: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(text).matches);
  useEffect(() => {
    const query = window.matchMedia(text);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [text]);
  return matches;
}
