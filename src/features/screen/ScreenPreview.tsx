import { useLayoutEffect, useRef, useState } from 'react';
import './ScreenPreview.css';

/** The size the preview lays the screen out at before shrinking it: a 1080p projector, halved. */
const SCREEN_WIDTH = 1600;
const SCREEN_HEIGHT = 900;

/**
 * The main screen itself, live and shrunk to fit, so the host sees what the room sees without
 * turning round. It is only a picture: it takes no clicks or focus.
 */
export function ScreenPreview({ eventId }: { eventId: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const fit = () => setScale(frame.clientWidth / SCREEN_WIDTH);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className="screen-preview">
      <iframe
        className="screen-preview__frame"
        src={`/admin/e/${eventId}/screen`}
        title="Live preview of the main screen"
        width={SCREEN_WIDTH}
        height={SCREEN_HEIGHT}
        tabIndex={-1}
        // Lets a page hide the preview on a phone without the phone loading it.
        loading="lazy"
        inert
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}
